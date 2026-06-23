import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchPipeline,
  fetchPureFinanceStats,
  fetchSessionLogs,
  fetchTeamUsers,
  type PipelineStats,
  type PureFinanceStats,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { WeatherWidget } from "./WeatherWidget";
import { AminaAvatar } from "./AminaAvatar";
import { UserGreeting } from "./UserGreeting";

type AdminDashData = {
  pipeline: PipelineStats | null;
  submissions: PureFinanceStats | null;
  teamCount: number;
  activeSessions: number;
};

type MetricProps = {
  label: string;
  value: number;
  hint: string;
  live?: boolean;
};

function MetricTile({ label, value, hint, live }: MetricProps) {
  return (
    <div className="admin-metric">
      <div className="admin-metric-head">
        <span className="admin-metric-label">{label}</span>
        {live && (
          <span className="admin-live-pill">
            <span className="admin-live-dot" aria-hidden />
            LIVE
          </span>
        )}
      </div>
      <p className="admin-metric-value">{value.toLocaleString()}</p>
      <p className="admin-metric-hint">{hint}</p>
    </div>
  );
}

type ActionProps = {
  to: string;
  title: string;
  meta: string;
  code: string;
};

function ActionTile({ to, title, meta, code }: ActionProps) {
  return (
    <Link to={to} className="admin-action-tile">
      <span className="admin-action-code">{code}</span>
      <strong className="admin-action-title">{title}</strong>
      <span className="admin-action-meta">{meta}</span>
      <span className="admin-action-arrow" aria-hidden>
        →
      </span>
    </Link>
  );
}

export function AdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<AdminDashData>({
    pipeline: null,
    submissions: null,
    teamCount: 0,
    activeSessions: 0,
  });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      fetchPipeline().catch(() => null),
      fetchPureFinanceStats().catch(() => null),
      fetchTeamUsers().catch(() => []),
      fetchSessionLogs({ active_only: true, limit: 50 }).catch(() => []),
    ]).then(([pipeline, submissions, users, sessions]) => {
      setData({
        pipeline,
        submissions,
        teamCount: users.length,
        activeSessions: new Set(sessions.map((s) => s.username)).size,
      });
      setLoaded(true);
    });
  }, []);

  const newWeb = data.submissions?.new ?? 0;
  const newPre = data.submissions?.pre_applications_new ?? 0;
  const needsAttention = newWeb + newPre;
  const now = new Date();
  const timeLabel = now.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <div className={`admin-dashboard ${loaded ? "admin-dashboard-loaded" : ""}`}>
      {needsAttention > 0 && (
        <div className="admin-alert" role="status">
          <div className="admin-alert-icon" aria-hidden>
            !
          </div>
          <div className="admin-alert-body">
            <p className="admin-alert-title">
              {needsAttention} inbound record{needsAttention === 1 ? "" : "s"} awaiting review
            </p>
            <p className="admin-alert-meta">
              {newPre > 0 && `${newPre} pre-application${newPre === 1 ? "" : "s"}`}
              {newPre > 0 && newWeb > 0 && " · "}
              {newWeb > 0 && `${newWeb} website lead${newWeb === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="admin-alert-actions">
            {newPre > 0 && (
              <Link to="/pre-applications" className="admin-dash-btn admin-dash-btn-primary admin-dash-btn-sm">
                Review pre-apps
              </Link>
            )}
            {newWeb > 0 && (
              <Link to="/applications" className="admin-dash-btn admin-dash-btn-ghost admin-dash-btn-sm">
                Website leads
              </Link>
            )}
          </div>
        </div>
      )}

      <section className="admin-section">
        <div className="admin-section-head">
          <h2 className="admin-section-title">Telemetry</h2>
          <p className="admin-section-desc">Live counters across workspace modules</p>
        </div>
        <div className="admin-metric-grid">
          <MetricTile label="Team users" value={data.teamCount} hint="Registered CRM accounts" />
          <MetricTile
            label="Online now"
            value={data.activeSessions}
            hint="Active in last 30 min"
            live={data.activeSessions > 0}
          />
          <MetricTile label="Website leads" value={data.submissions?.total ?? 0} hint={`${newWeb} new direct`} />
          <MetricTile
            label="Pre-applications"
            value={data.submissions?.pre_applications_total ?? 0}
            hint={`${newPre} new prequal`}
          />
          <MetricTile label="Pipeline total" value={data.pipeline?.total ?? 0} hint="Production book" />
          <MetricTile label="Needs contact" value={data.pipeline?.new ?? 0} hint="Status: new" />
        </div>
      </section>

      <header className="admin-dash-hero">
        <div className="admin-dash-hero-grid" aria-hidden />
        <div className="admin-dash-hero-glow" aria-hidden />
        <div className="admin-dash-hero-inner">
          <div className="admin-dash-hero-copy">
            <p className="admin-dash-eyebrow">
              <span className="admin-dash-chip">SYS.ADMIN</span>
              <span className="admin-dash-time">{timeLabel}</span>
            </p>
            {user ? (
              <UserGreeting variant="hero" />
            ) : (
              <h1 className="admin-dash-title">
                Command <span className="admin-dash-title-accent">Center</span>
              </h1>
            )}
            <p className="admin-dash-subtitle">
              Real-time view of submissions, team sessions, and pipeline throughput across Pure Capital CRM.
            </p>
          </div>
          <div className="admin-dash-hero-media shrink-0">
            <AminaAvatar size={280} showBadge showNameTag badgeLabel="Coming Soon" nameTagLabel="Amina your Ai Agent" />
          </div>
          <div className="admin-dash-hero-actions">
            <Link to="/pre-applications" className="admin-dash-btn admin-dash-btn-primary">
              Pre-Applications
            </Link>
            <Link to="/admin" className="admin-dash-btn admin-dash-btn-ghost">
              Team control
            </Link>
          </div>
        </div>
      </header>

      <div className="admin-panels-grid">
        <section className="admin-panel-card">
          <div className="admin-panel-card-bar" aria-hidden />
          <h2 className="admin-panel-card-title">Submissions</h2>
          <p className="admin-panel-card-desc">
            Prequalification inbox syncs documents and rep attribution. Website leads ingest legacy JSON submissions.
          </p>
          <div className="admin-action-grid">
            <ActionTile
              to="/pre-applications"
              code="INBOX.PRE"
              title="Pre-Applications"
              meta={`${data.submissions?.pre_applications_total ?? 0} total · sync inbox`}
            />
            <ActionTile
              to="/applications"
              code="INBOX.WEB"
              title="Website Leads"
              meta={`${data.submissions?.total ?? 0} total · legacy sync`}
            />
          </div>
        </section>

        <section className="admin-panel-card">
          <div className="admin-panel-card-bar admin-panel-card-bar-alt" aria-hidden />
          <h2 className="admin-panel-card-title">Operations</h2>
          <p className="admin-panel-card-desc">
            User provisioning, prequalify links, session audit, and pipeline management from a single control surface.
          </p>
          <div className="admin-action-grid">
            <ActionTile to="/admin" code="CTRL.ADM" title="Admin panel" meta="Users · links · sessions" />
            <ActionTile
              to="/crm"
              code="PIPE.CRM"
              title="Pipeline"
              meta={`${data.pipeline?.won ?? 0} won · ${data.pipeline?.total ?? 0} total`}
            />
            <ActionTile to="/finder" code="TOOL.FND" title="Find leads" meta="Statewide owner search" />
            <ActionTile to="/calculator" code="TOOL.CAL" title="Loan calculator" meta="Payment & MCA quotes" />
            <ActionTile to="/psf-generator" code="TOOL.PSF" title="PSF generator" meta="Agreement & email drafts" />
          </div>
        </section>
      </div>

      <WeatherWidget />
    </div>
  );
}
