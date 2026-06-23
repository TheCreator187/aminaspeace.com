# Security hardening (aminaspeace.com)

## Application (FastAPI)

- **Production validation** on startup: bcrypt password hash only, 32+ char `AMINA_SESSION_SECRET`, no plaintext password in `.env`.
- **Login brute-force guard**: per-IP and per-username lockout after repeated failures; failures logged in `audit_logs`.
- **Rate limits**: public forms (~15/min/IP), authenticated API (~180/min/IP).
- **Headers**: HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy.
- **Host allowlist** via `TrustedHostMiddleware` when `PRODUCTION_HARDENING=true`.
- **CORS** restricted to configured origins; methods/headers limited.
- **API docs disabled** when `DISABLE_API_DOCS=true` (default in production).
- **Request guard**: blocks common probe paths and oversized bodies; basic SQLi/XSS path filtering.
- **JWT sessions**: 8h default expiry with `iat` claim.

## Nginx (edge)

1. Copy rate-limit zones once:
   ```bash
   sudo cp deploy/nginx-rate-limit.conf /etc/nginx/conf.d/aminaspeace-rate-limit.conf
   # Ensure nginx.conf http {} includes: include /etc/nginx/conf.d/*.conf;
   ```
2. Deploy site config:
   ```bash
   sudo cp deploy/nginx-aminaspeace.conf /etc/nginx/sites-available/aminaspeace.com
   sudo nginx -t && sudo systemctl reload nginx
   ```

## Required `.env` on server

```bash
AMINA_SESSION_SECRET=$(openssl rand -hex 32)   # 64 hex chars
AMINA_AUTH_PASSWORD_HASH=<bcrypt from setup-team-auth.sh>
# Do NOT set AMINA_AUTH_PASSWORD in production
PRODUCTION_HARDENING=true
DISABLE_API_DOCS=true
```

Local development: set `PRODUCTION_HARDENING=false` if you use a plaintext dev password.

## PII

- Full SSN never stored in CRM DB; only last 4 on `pure_finance_applications`.
- Submission JSON on disk is read-only mount; not exposed via API schema.

## Ops checklist

- [ ] `.env` excluded from rsync (`deploy/full-deploy.sh`)
- [ ] API/DB bound to `127.0.0.1` only (docker-compose)
- [ ] SSH key-only login, UFW allow 22/80/443
- [ ] Optional: `fail2ban` jail for nginx `limit_req` 429/403
- [ ] Rotate `AMINA_SESSION_SECRET` and password if breach suspected
