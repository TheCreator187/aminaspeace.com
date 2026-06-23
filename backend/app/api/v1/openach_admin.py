"""Admin-only access to self-hosted OpenACH (ACH origination)."""

from __future__ import annotations

import re
import time
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.responses import Response as RawResponse

from app.core.config import settings
from app.core.openach_gate import (
    make_browse_token,
    make_openach_cookie,
    openach_cookie_name,
    verify_browse_token,
    verify_openach_cookie,
)
from app.core.security import require_admin

router = APIRouter(prefix="/admin/openach")

_HOP_HEADERS = frozenset(
    {
        "connection",
        "keep-alive",
        "proxy-authenticate",
        "proxy-authorization",
        "te",
        "trailers",
        "transfer-encoding",
        "upgrade",
        "content-encoding",
        "content-length",
    }
)

# jQuery Mobile 1.4.5 CDN URLs are dead; jQuery UI ships inside OpenACH /assets/.
# Server-side OpenACH PHP sessions keyed by admin username or browse token.
_upstream_sessions: dict[str, tuple[float, str]] = {}


def _openach_public_root(request: Request) -> str:
    host = request.headers.get("host", "localhost")
    return f"{_public_scheme(request)}://{host}/openach"


def _jquery_vendor_urls(request: Request) -> tuple[str, str]:
    root = _openach_public_root(request) + "/js/vendor/jquery-mobile-1.4.3"
    return f"{root}/jquery.mobile-1.4.3.min.css", f"{root}/jquery.mobile-1.4.3.min.js"


def _rewrite_jquery_assets(text: str, base_href: str, request: Request) -> str:
    """Point jQuery UI/Mobile at OpenACH-local assets (dead CDNs break login UI)."""
    base = base_href.rstrip("/") + "/"
    mob_css, mob_js = _jquery_vendor_urls(request)
    m = re.search(r"/assets/([a-f0-9]+)/jquery\.js", text)
    if m:
        h = m.group(1)
        ui_css = f"{base}assets/{h}/jui/css/base/jquery-ui.css"
        ui_js = f"{base}assets/{h}/jui/js/jquery-ui.min.js"
        for old in (
            "https://code.jquery.com/ui/1.11.4/themes/base/jquery-ui.css",
            "http://code.jquery.com/ui/1.11.4/themes/base/jquery-ui.css",
            "https://cdnjs.cloudflare.com/ajax/libs/jqueryui/1.11.4/themes/base/jquery-ui.min.css",
            "https://cdnjs.cloudflare.com/ajax/libs/jqueryui/1.11.4/jquery-ui.min.css",
            "https://cdnjs.cloudflare.com/ajax/libs/jqueryui/1.11.4/jquery-ui.css",
            "https://cdn.jsdelivr.net/npm/jqueryui@1.11.4/jquery-ui.min.css",
        ):
            text = text.replace(old, ui_css)
        for old in (
            "https://code.jquery.com/ui/1.11.4/jquery-ui.min.js",
            "http://code.jquery.com/ui/1.11.4/jquery-ui.min.js",
            "https://cdnjs.cloudflare.com/ajax/libs/jqueryui/1.11.4/jquery-ui.min.js",
        ):
            text = text.replace(old, ui_js)

    for old in (
        "https://code.jquery.com/mobile/1.4.5/jquery.mobile-1.4.5.min.css",
        "http://code.jquery.com/mobile/1.4.5/jquery.mobile-1.4.5.min.css",
        "https://cdnjs.cloudflare.com/ajax/libs/jquery-mobile/1.4.5/jquery.mobile-1.4.5.min.css",
        "https://cdn.jsdelivr.net/npm/jquery-mobile-dist@1.4.3/jquery.mobile-1.4.3.min.css",
    ):
        text = text.replace(old, mob_css)
    for old in (
        "https://code.jquery.com/mobile/1.4.5/jquery.mobile-1.4.5.min.js",
        "http://code.jquery.com/mobile/1.4.5/jquery.mobile-1.4.5.min.js",
        "https://cdnjs.cloudflare.com/ajax/libs/jquery-mobile/1.4.5/jquery.mobile-1.4.5.min.js",
        "https://cdn.jsdelivr.net/npm/jquery-mobile-dist@1.4.3/jquery.mobile-1.4.3.min.js",
    ):
        text = text.replace(old, mob_js)
    return text


def _rewrite_root_absolute_urls(text: str, base_href: str) -> str:
    for root in (
        "assets",
        "css",
        "js",
        "images",
        "favicon.png",
        "index.php",
    ):
        for q in ('"', "'"):
            text = text.replace(f"{q}/{root}", f"{q}{base_href}{root}")
        text = text.replace(f"url(/{root}", f"url({base_href}{root}")
        text = text.replace(f"url('/{root}", f"url('{base_href}{root}")
        text = text.replace(f'url("/{root}', f'url("{base_href}{root}')
    return text


_DOCKER_HOST_PREFIXES = (
    "https://openach/",
    "http://openach/",
    "https://openach:",
    "http://openach:",
    "//openach/",
    "//openach:",
)


def _base() -> str:
    return settings.openach_internal_url.rstrip("/")


def _public_host(request: Request) -> str:
    return (request.headers.get("host") or "localhost").split(":")[0]


def _public_scheme(request: Request) -> str:
    raw = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    if raw == "https":
        return "https"
    if settings.production_hardening:
        return "https"
    host = _public_host(request).lower()
    if host.endswith("aminaspeace.com"):
        return "https"
    return request.url.scheme or "http"


def _crm_back_url(request: Request) -> str:
    host = request.headers.get("host", "localhost")
    return f"{_public_scheme(request)}://{host}/admin/openach"


def _browse_prefix(request: Request, token: str) -> str:
    host = request.headers.get("host", "localhost")
    scheme = _public_scheme(request)
    api = settings.api_prefix.rstrip("/")
    return f"{scheme}://{host}{api}/admin/openach/browse/{token}"


def _extract_csrf(html: str) -> str | None:
    m = re.search(r'name="YII_CSRF_TOKEN"\s+value="([^"]+)"', html)
    return m.group(1) if m else None


def _merge_cookie_header(headers: dict[str, str], extra: str) -> None:
    if not extra:
        return
    existing = headers.get("cookie") or headers.get("Cookie") or ""
    headers["Cookie"] = f"{existing}; {extra}" if existing else extra


def _browser_openach_session(request: Request) -> str | None:
    return request.cookies.get("PHPSESSID")


async def _bootstrap_openach_session(request: Request, cache_key: str) -> str | None:
    """Log into OpenACH upstream using configured admin credentials (proxy session)."""
    login = (settings.openach_admin_login or "").strip()
    password = settings.openach_admin_password.strip()
    if not login or not password:
        return None

    cached = _upstream_sessions.get(cache_key)
    if cached and cached[0] > time.time():
        return cached[1]

    headers = _upstream_headers(request)
    login_url = f"{_base()}/index.php?r=site/login"

    async with httpx.AsyncClient(timeout=30.0, follow_redirects=False) as client:
        r = await client.get(login_url, headers=headers)
        csrf = _extract_csrf(r.text)
        data: dict[str, str] = {
            "LoginForm[username]": login,
            "LoginForm[password]": password,
            "yt0": "Login",
        }
        if csrf:
            data["YII_CSRF_TOKEN"] = csrf
        r2 = await client.post(login_url, headers=headers, data=data)
        sess = client.cookies.get("PHPSESSID")
        if not sess:
            return None
        if r2.status_code not in (200, 302):
            return None

    _upstream_sessions[cache_key] = (time.time() + 3600, sess)
    return sess


def _rewrite_location(loc: str, browse_base: str, request: Request) -> str:
    if not loc:
        return loc
    browse = browse_base.rstrip("/")
    host = _public_host(request)

    if loc.startswith("/"):
        return f"{browse}/{loc.lstrip('/')}"

    if loc.startswith("http://"):
        loc = "https://" + loc[7:]

    for prefix in _DOCKER_HOST_PREFIXES:
        if loc.startswith(prefix):
            rest = loc[len(prefix) :]
            if rest.startswith("/"):
                rest = rest.lstrip("/")
            elif ":" in prefix:
                slash = rest.find("/")
                rest = rest[slash + 1 :] if slash >= 0 else ""
            return f"{browse}/{rest.lstrip('/')}" if rest else browse + "/"

    for scheme in ("https://", "http://"):
        root = f"{scheme}{host}/"
        if loc == root or loc == root.rstrip("/"):
            return browse + "/"
        if loc.startswith(root):
            return f"{browse}/{loc[len(root):].lstrip('/')}"

    internal = _base()
    if loc.startswith(internal):
        return loc.replace(internal, browse, 1)
    return loc


def _rewrite_content(text: str, browse_base: str, request: Request) -> str:
    browse = browse_base.rstrip("/")
    base_href = browse + "/"
    host = _public_host(request)
    crm_back = _crm_back_url(request)

    for prefix in _DOCKER_HOST_PREFIXES:
        text = text.replace(prefix, base_href)

    internal = _base()
    if internal:
        text = text.replace(internal + "/", base_href)
        text = text.replace(internal, browse)

    parsed = urlparse(internal)
    if parsed.hostname:
        ih = parsed.hostname
        for scheme in ("https", "http"):
            text = text.replace(f"{scheme}://{ih}/", base_href)
            if parsed.port:
                text = text.replace(f"{scheme}://{ih}:{parsed.port}/", base_href)

    for scheme in ("http", "https"):
        for h in (host, f"www.{host}"):
            root = f"{scheme}://{h}"
            text = text.replace(root + "/", base_href)
            text = text.replace(root + '"', base_href + '"')
            text = text.replace(root + "'", base_href + "'")
            text = text.replace(root + ";", base_href + ";")

    for old, new in (
        ('href="/', f'href="{base_href}'),
        ("href='/", f"href='{base_href}"),
        ('src="/', f'src="{base_href}'),
        ("src='/", f"src='{base_href}"),
        ('action="/', f'action="{base_href}'),
        ("action='/", f"action='{base_href}"),
        ('url("/', f'url("{base_href}'),
        ("url('/", f"url('{base_href}"),
    ):
        text = text.replace(old, new)

    text = _rewrite_root_absolute_urls(text, base_href)
    text = _rewrite_jquery_assets(text, base_href, request)

    if "<head" in text.lower():
        if not re.search(r"<base\s", text, flags=re.I):
            text = re.sub(
                r"(<head[^>]*>)",
                rf'\1<base href="{base_href}">',
                text,
                count=1,
                flags=re.I,
            )

    if "text/html" in text.lower()[:200] or "<html" in text[:4096].lower():
        text = re.sub(r"<!DOCTYPE[^>]*>", "<!DOCTYPE html>", text, count=1, flags=re.I)

    crm_bar = (
        f'<div id="crm-openach-bar" style="position:sticky;top:0;z-index:99999;background:#163a52;color:#fff;'
        f'padding:0.5rem 1rem;font:600 14px/1.4 system-ui,sans-serif;display:flex;align-items:center;gap:1rem;">'
        f'<a id="crm-openach-back" href="{crm_back}" data-ajax="false" rel="external" '
        f'style="color:#8ecae6;text-decoration:none;">← Back to CRM</a>'
        f'<span>OpenACH</span></div>'
        f'<script>document.getElementById("crm-openach-back")?.addEventListener("click",function(e){{'
        f'e.preventDefault();window.location.replace("{crm_back}");}});</script>'
    )
    text = re.sub(
        r"<body(\s[^>]*)?>",
        lambda m: f"<body{m.group(1) or ''}>{crm_bar}",
        text,
        count=1,
        flags=re.I,
    )
    return text


def _upstream_headers(request: Request) -> dict[str, str]:
    public_host = request.headers.get("host", "localhost")
    scheme = _public_scheme(request)
    headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in ("host", "authorization") and k.lower() not in _HOP_HEADERS
    }
    headers["Host"] = public_host
    headers["X-Forwarded-Host"] = public_host
    headers["X-Forwarded-Proto"] = scheme
    headers["Forwarded"] = f"proto={scheme};host={public_host}"
    if request.client:
        headers["X-Forwarded-For"] = request.client.host
    return headers


def _normalize_out_headers(headers: httpx.Headers, request: Request) -> dict[str, str]:
    out: dict[str, str] = {}
    secure = _public_scheme(request) == "https"
    for k, v in headers.multi_items():
        kl = k.lower()
        if kl in _HOP_HEADERS or kl == "x-frame-options":
            continue
        if kl == "set-cookie":
            if "PHPSESSID=" in v:
                name_val = v.split(";", 1)[0].strip()
                cookie = f"{name_val}; Path=/; HttpOnly; SameSite=Lax"
                if secure:
                    cookie += "; Secure"
                out["set-cookie"] = cookie
            continue
        out[k] = v
    return out


async def _proxy_openach(token: str, path: str, request: Request) -> Response:
    if not settings.openach_enabled:
        return RawResponse(status_code=503, content="OpenACH disabled")
    if not verify_browse_token(token):
        return RawResponse(
            status_code=403,
            content="Session expired. Return to CRM → OpenACH and click Launch again.",
            media_type="text/plain",
        )

    browse_base = _browse_prefix(request, token)
    upstream_path = path.strip("/")

    headers = _upstream_headers(request)
    body = await request.body()

    new_sess: str | None = None
    if not _browser_openach_session(request):
        new_sess = await _bootstrap_openach_session(request, token)
        if new_sess:
            _merge_cookie_header(headers, f"PHPSESSID={new_sess}")

    async with httpx.AsyncClient(timeout=120.0, follow_redirects=False) as client:
        upstream = f"{_base()}/{upstream_path}" if upstream_path else f"{_base()}/"
        if request.url.query:
            upstream = f"{upstream}?{request.url.query}"
        upstream_resp = await client.request(
            request.method,
            upstream,
            headers=headers,
            content=body if body else None,
        )

    if upstream_resp.status_code in (301, 302, 303, 307, 308):
        loc = _rewrite_location(
            upstream_resp.headers.get("location", ""),
            browse_base,
            request,
        )
        return RedirectResponse(url=loc, status_code=upstream_resp.status_code)

    out_headers = _normalize_out_headers(upstream_resp.headers, request)
    out_headers["X-Frame-Options"] = "SAMEORIGIN"
    out_headers["Content-Security-Policy"] = "frame-ancestors 'self'"

    content = upstream_resp.content
    ctype = (upstream_resp.headers.get("content-type") or "").lower()
    if any(t in ctype for t in ("text/html", "text/css", "javascript", "json")):
        text = content.decode(upstream_resp.encoding or "utf-8", errors="replace")
        content = _rewrite_content(text, browse_base, request).encode("utf-8")

    resp = RawResponse(
        content=content,
        status_code=upstream_resp.status_code,
        headers=out_headers,
        media_type=ctype or None,
    )
    if new_sess:
        resp.set_cookie(
            key="PHPSESSID",
            value=new_sess,
            path="/",
            httponly=True,
            secure=_public_scheme(request) == "https",
            samesite="lax",
        )
    return resp


@router.get("/auth-check")
async def openach_auth_check(request: Request) -> Response:
    if verify_openach_cookie(request.cookies.get(openach_cookie_name())):
        return Response(status_code=200)
    return Response(status_code=403)


@router.get("/status")
async def openach_status(_admin: str = Depends(require_admin)) -> dict:
    reachable = False
    if settings.openach_enabled:
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                r = await client.get(f"{_base()}/")
                reachable = r.status_code < 500
        except Exception:
            reachable = False
    return {
        "enabled": settings.openach_enabled,
        "reachable": reachable,
        "embed_path": f"{settings.api_prefix.rstrip('/')}/admin/openach/browse/",
    }


@router.get("/login-info")
async def openach_login_info(admin: str = Depends(require_admin)) -> dict:
    login = (settings.openach_admin_login or admin).strip()
    password = settings.openach_admin_password.strip()
    return {
        "username": login,
        "password_configured": bool(password),
        "note": (
            "OpenACH opens in a secure workspace. You are signed in automatically when "
            "server credentials are configured. Manual login uses the username and password below."
        ),
    }


@router.get("/login-info/password")
async def openach_login_password(_admin: str = Depends(require_admin)) -> dict:
    if not settings.openach_admin_password.strip():
        from fastapi import HTTPException

        raise HTTPException(404, "OpenACH password not configured on server")
    return {"password": settings.openach_admin_password}


@router.post("/grant")
async def grant_openach_access(
    request: Request,
    admin: str = Depends(require_admin),
) -> JSONResponse:
    if not settings.openach_enabled:
        return JSONResponse(status_code=503, content={"detail": "OpenACH is not enabled on this server"})
    embed_url = f"{_openach_public_root(request)}/"
    cookie_val = make_openach_cookie(admin)
    phpsessid = await _bootstrap_openach_session(request, admin)
    resp = JSONResponse({"embed_url": embed_url, "username": admin})
    resp.set_cookie(
        key=openach_cookie_name(),
        value=cookie_val,
        httponly=True,
        secure=settings.production_hardening,
        samesite="lax",
        path="/",
        max_age=8 * 3600,
    )
    if phpsessid:
        resp.set_cookie(
            key="PHPSESSID",
            value=phpsessid,
            path="/",
            httponly=True,
            secure=_public_scheme(request) == "https",
            samesite="lax",
            max_age=8 * 3600,
        )
    return resp


@router.post("/revoke")
async def revoke_openach_access(_admin: str = Depends(require_admin)) -> JSONResponse:
    resp = JSONResponse({"status": "revoked"})
    resp.delete_cookie(key=openach_cookie_name(), path="/")
    return resp


@router.api_route("/browse/{token}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
async def browse_openach_root(token: str, request: Request) -> Response:
    return await _proxy_openach(token, "", request)


@router.api_route("/browse/{token}/", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
async def browse_openach_root_slash(token: str, request: Request) -> Response:
    return await _proxy_openach(token, "", request)


@router.api_route("/browse/{token}/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
async def browse_openach(token: str, path: str, request: Request) -> Response:
    return await _proxy_openach(token, path, request)
