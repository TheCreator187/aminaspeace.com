import { useCallback, useEffect, useState } from "react";
import {
  grantOpenAchAccess,
  fetchOpenAchStatus,
  fetchOpenAchLoginInfo,
  fetchOpenAchLoginPassword,
} from "../lib/api";
import { SectionTitle } from "../components/ui";

export function OpenAchPage() {
  const [status, setStatus] = useState<{ enabled: boolean; reachable: boolean; embed_path: string } | null>(null);
  const [loginInfo, setLoginInfo] = useState<{ username: string; password_configured: boolean; note: string } | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [granting, setGranting] = useState(false);

  const loadStatus = useCallback(async () => {
    const [s, info] = await Promise.all([fetchOpenAchStatus(), fetchOpenAchLoginInfo()]);
    setStatus(s);
    setLoginInfo(info);
    return s;
  }, []);

  useEffect(() => {
    loadStatus()
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load OpenACH status"))
      .finally(() => setLoading(false));
  }, [loadStatus]);

  async function revealPassword() {
    try {
      const { password: p } = await fetchOpenAchLoginPassword();
      setPassword(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Password not configured on server");
    }
  }

  async function goToOpenAch(newTab = false) {
    setGranting(true);
    setError("");
    try {
      const { embed_url } = await grantOpenAchAccess();
      if (newTab) {
        window.open(embed_url, "_blank", "noopener,noreferrer");
      } else {
        window.location.assign(embed_url);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start OpenACH session");
      setGranting(false);
    }
  }

  return (
    <div className="openach-page">
      <SectionTitle kicker="Admin" title="OpenACH">
        Secure ACH origination — separate login from the CRM.
      </SectionTitle>

      {loading && <p className="openach-muted">Checking OpenACH…</p>}
      {error && <p className="openach-error" role="alert">{error}</p>}

      {loginInfo && (
        <div className="panel openach-panel openach-login-panel">
          <p className="openach-login-note">{loginInfo.note}</p>
          <dl className="openach-login-dl">
            <dt>OpenACH username</dt>
            <dd><code>{loginInfo.username}</code></dd>
            <dt>OpenACH password</dt>
            <dd>
              {password ? (
                <code>{password}</code>
              ) : loginInfo.password_configured ? (
                <button type="button" className="btn-ghost" onClick={() => void revealPassword()}>
                  Show password
                </button>
              ) : (
                <span className="openach-muted">Not set — run deploy/provision-openach-user.sh on the server</span>
              )}
            </dd>
          </dl>
        </div>
      )}

      {status && !status.enabled && (
        <div className="panel openach-panel">
          <p>OpenACH is not enabled. Run deploy/setup-openach.sh on the server.</p>
        </div>
      )}

      {status?.enabled && !status.reachable && (
        <div className="panel openach-panel openach-panel-warn">
          <p>OpenACH is not responding. Run docker compose up -d openach on the server.</p>
        </div>
      )}

      {status?.enabled && status.reachable && (
        <>
          <div className="openach-actions">
            <button type="button" className="btn-primary" disabled={granting} onClick={() => void goToOpenAch(false)}>
              {granting ? "Opening…" : "Open OpenACH"}
            </button>
            <button type="button" className="btn-ghost" disabled={granting} onClick={() => void goToOpenAch(true)}>
              Open in new tab
            </button>
          </div>
          <p className="openach-muted">
            You should be signed in automatically. If you see a login screen, use the OpenACH username and password above (not your CRM password).
          </p>
        </>
      )}
    </div>
  );
}
