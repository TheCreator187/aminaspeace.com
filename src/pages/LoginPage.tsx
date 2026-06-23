import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { PureCapitalLogo } from "../components/PureCapitalLogo";
import { Button, Input } from "../components/ui";
import { useAuth } from "../lib/auth";

export function LoginPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const from = "/";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(username, password);
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign-in failed";
      setError(
        msg,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-login">
      <div className="admin-login-grid">
        <section className="admin-login-brand">
          <PureCapitalLogo width={280} className="admin-login-logo" />
          <p className="admin-login-kicker">purecapital.us</p>
          <h1 className="admin-login-title">Pure Capital CRM</h1>
          <p className="admin-login-tagline">
            Lead discovery, pipeline management, and loan applications — one secure workspace for your team.
          </p>
          <ul className="admin-login-features" aria-hidden>
            <li>Live business search & intercept scoring</li>
            <li>Pipeline for hundreds of prospects</li>
            <li>Website applications synced automatically</li>
            <li>Built-in onboarding & training for new team members</li>
          </ul>
        </section>

        <section className="admin-login-card-wrap">
          <div className="admin-login-card">
            <div className="admin-login-card-logo lg:hidden">
              <PureCapitalLogo width={140} />
            </div>
            <h2 className="admin-login-card-title">Team sign in</h2>
            <p className="admin-login-card-sub">Authorized Pure Capital staff only.</p>
            <form onSubmit={handleSubmit} className="admin-login-form">
              <Input
                label="Username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              {error && (
                <p className="admin-login-error" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full admin-login-submit" disabled={busy}>
                {busy ? "Signing in…" : "Continue to dashboard"}
              </Button>
            </form>
            <p className="admin-login-foot">
              Powered by <span className="font-semibold text-[var(--color-navy)]">Amina</span> intelligence
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
