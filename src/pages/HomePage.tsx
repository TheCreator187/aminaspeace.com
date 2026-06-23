import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AdminDashboard } from "../components/AdminDashboard";
import { WeatherWidget } from "../components/WeatherWidget";
import { AminaAvatar } from "../components/AminaAvatar";
import { Button, Panel, StatCard, Tip } from "../components/ui";
import { fetchPipeline, type PipelineStats } from "../lib/api";
import { ALL_TRAINING_MODULES } from "../content/training";
import { hasCompletedOnboarding, trainingProgress } from "../lib/onboarding";
import { useAuth } from "../lib/auth";
import { UserGreeting } from "../components/UserGreeting";

const allModules = [
  {
    title: "Training & onboarding",
    desc: "Learn products, sales techniques, and build your own pitch — plus CRM workflow.",
    to: "/training",
    cta: "Open training",
  },
  {
    title: "Find leads",
    desc: "Pick a state — we search for business owners and all loan types statewide. Results sync to Pipeline.",
    to: "/finder",
    cta: "Start a search",
  },
  {
    title: "Pipeline",
    desc: "Track stages, add notes, log calls and emails, and assign team members.",
    to: "/crm",
    cta: "View pipeline",
  },
  {
    title: "Website Leads",
    desc: "Direct purecapital.us submissions (not team prequalify links).",
    to: "/applications",
    cta: "View leads",
  },
  {
    title: "Pre-Applications",
    desc: "Submissions from team prequalify links — see who handed out each link.",
    to: "/pre-applications",
    cta: "View pre-apps",
  },
  {
    title: "PSF generator",
    desc: "Draft Professional Service Fee agreements and client emails with fee math.",
    to: "/psf-generator",
    cta: "Open PSF generator",
  },
  {
    title: "Loan calculator",
    desc: "Quote monthly payments, total interest, and MCA payback for client conversations.",
    to: "/calculator",
    cta: "Open calculator",
  },
];

export function HomePage() {
  const { user, isAdmin } = useAuth();
  const [pipeline, setPipeline] = useState<PipelineStats | null>(null);

  useEffect(() => {
    fetchPipeline().then(setPipeline).catch(() => setPipeline(null));
  }, []);

  const newCount = pipeline?.new ?? 0;
  const total = pipeline?.total ?? 0;
  const trainPct = useMemo(() => trainingProgress(user, ALL_TRAINING_MODULES.length), [user]);
  const showTrainingBanner = !isAdmin && (!hasCompletedOnboarding(user) || trainPct < 100);

  if (isAdmin) {
    return <AdminDashboard />;
  }

  return (
    <div className="mx-auto max-w-5xl">
      {showTrainingBanner && (
        <Panel glow className="mb-6 training-home-banner">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">New here?</p>
              <h2 className="mt-1 text-lg font-semibold text-[var(--color-navy)]">Complete your onboarding & training</h2>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                {trainPct === 0
                  ? "Take the welcome tour and work through all 11 sales chapters — about 90 minutes total."
                  : `${trainPct}% complete — pick up where you left off.`}
              </p>
            </div>
            <Link to="/training">
              <Button>{trainPct === 0 ? "Start training" : "Continue training"}</Button>
            </Link>
          </div>
        </Panel>
      )}


      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Leads in pipeline" value={total} hint="Production leads only" />
        <StatCard label="Need first contact" value={newCount} hint="Status: New" />
        <StatCard label="Won deals" value={pipeline?.won ?? 0} hint="Closed successfully" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          <div className="mb-6">
            <UserGreeting variant="section" fallback="Welcome back" />
            <p className="mt-2 max-w-2xl text-base text-[var(--color-muted)] leading-relaxed">
              Find prospects, work your pipeline, and run quick payment math on calls.
            </p>
          </div>
          <Tip>
            <strong>Tip:</strong> Run a search in Find leads first, then manage follow-ups in Pipeline.
          </Tip>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/finder">
              <Button>Search by state</Button>
            </Link>
            <Link to="/crm">
              <Button variant="ghost">Open pipeline</Button>
            </Link>
            <Link to="/calculator">
              <Button variant="ghost">Loan calculator</Button>
            </Link>
            <Link to="/psf-generator">
              <Button variant="ghost">PSF generator</Button>
            </Link>
          </div>
        </div>
        <div className="flex justify-center lg:justify-end">
          <div className="home-avatar-wrap"><AminaAvatar size={320} showBadge showNameTag badgeLabel="Coming Soon" nameTagLabel="Amina your Ai Agent" /></div>
        </div>
      </div>

      <h2 className="mt-10 mb-4 text-lg font-semibold text-[var(--color-navy)]">What would you like to do?</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {allModules.filter((m) => m.to !== "/applications" && m.to !== "/pre-applications").map((m) => (
          <Panel key={m.to} className="flex flex-col transition hover:shadow-md">
            <h3 className="font-semibold text-[var(--color-navy)]">{m.title}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--color-muted)]">{m.desc}</p>
            <Link
              to={m.to}
              className="mt-4 inline-block text-sm font-semibold text-[var(--color-brand)] hover:text-[var(--color-navy)]"
            >
              {m.cta} →
            </Link>
          </Panel>
        ))}
      </div>

      <WeatherWidget />
    </div>
  );
}
