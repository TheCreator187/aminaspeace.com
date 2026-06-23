import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ALL_TRAINING_MODULES,
  PITCH_SECTION_LABELS,
  type PitchSections,
} from "../content/training";
import { OnboardingWizard } from "../components/OnboardingWizard";
import { Button, Panel, SectionTitle, Tip } from "../components/ui";
import {
  getCompletedModules,
  getPitchDraft,
  hydrateTrainingFromServer,
  markModuleComplete,
  resetOnboarding,
  resetPitchDraft,
  resetTrainingProgress,
  savePitchSection,
  trainingProgress,
} from "../lib/onboarding";
import { useAuth } from "../lib/auth";

const PITCH_KEYS = Object.keys(PITCH_SECTION_LABELS) as (keyof PitchSections)[];

export function TrainingPage() {
  const { user } = useAuth();
  const [completed, setCompleted] = useState(() => getCompletedModules(user));
  const [expanded, setExpanded] = useState<string | null>(ALL_TRAINING_MODULES[0]?.id ?? null);
  const [showTour, setShowTour] = useState(false);
  const [pitch, setPitch] = useState<PitchSections>(() => getPitchDraft(user));
  const [pitchOpen, setPitchOpen] = useState(true);

  const pct = useMemo(
    () => trainingProgress(user, ALL_TRAINING_MODULES.length),
    [user, completed],
  );


  useEffect(() => {
    if (!user) return;
    void hydrateTrainingFromServer(user).then(() => {
      setCompleted(getCompletedModules(user));
      setPitch(getPitchDraft(user));
    });
  }, [user]);

  const pitchFilled = useMemo(
    () => PITCH_KEYS.filter((k) => pitch[k].trim().length > 0).length,
    [pitch],
  );

  const updatePitch = useCallback(
    (section: keyof PitchSections, value: string) => {
      setPitch((prev) => ({ ...prev, [section]: value }));
      savePitchSection(user, section, value);
    },
    [user],
  );

  function toggleComplete(id: string) {
    markModuleComplete(user, id);
    setCompleted(getCompletedModules(user));
  }

  function handleReset() {
    resetOnboarding(user);
    resetTrainingProgress(user);
    resetPitchDraft(user);
    setCompleted(new Set());
    setPitch(getPitchDraft(user));
  }

  return (
    <div className="mx-auto max-w-4xl">
      {showTour && <OnboardingWizard onDone={() => setShowTour(false)} />}

      <SectionTitle kicker="Sales training" title="Training & onboarding">
        Learn every Pure Capital product, how to sell them, and build your own pitch. Progress is saved on this device per user.
      </SectionTitle>

      <Panel className="mb-6 training-progress-panel">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--color-muted)]">Your progress</p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-navy)]">{pct}% complete</p>
            <p className="mt-1 text-xs text-[var(--color-faint)]">
              {completed.size} of {ALL_TRAINING_MODULES.length} chapters finished
              {pitchFilled > 0 ? ` · Pitch worksheet ${pitchFilled}/${PITCH_KEYS.length} sections` : ""}
            </p>
          </div>
          <div className="training-progress-bar-wrap">
            <div className="training-progress-bar" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" type="button" onClick={() => setShowTour(true)}>
              Replay welcome tour
            </Button>
            <Button variant="ghost" type="button" onClick={handleReset}>
              Reset progress
            </Button>
          </div>
        </div>
      </Panel>

      <Panel className="mb-6 training-pitch-panel">
        <button
          type="button"
          className="training-pitch-head"
          onClick={() => setPitchOpen((o) => !o)}
          aria-expanded={pitchOpen}
        >
          <span>
            <span className="block font-semibold text-[var(--color-navy)]">Your sales pitch worksheet</span>
            <span className="mt-0.5 block text-sm text-[var(--color-muted)]">
              Draft your opening, qualifying questions, product fit, features & benefits, and close — saved as you type.
            </span>
          </span>
          <span className="text-sm text-[var(--color-brand)]">{pitchOpen ? "Hide" : "Show"}</span>
        </button>

        {pitchOpen && (
          <div className="training-pitch-body">
            {PITCH_KEYS.map((key) => {
              const meta = PITCH_SECTION_LABELS[key];
              return (
                <label key={key} className="training-pitch-field">
                  <span className="training-pitch-label">{meta.title}</span>
                  <textarea
                    className="training-pitch-textarea"
                    rows={4}
                    value={pitch[key]}
                    placeholder={meta.placeholder}
                    onChange={(e) => updatePitch(key, e.target.value)}
                  />
                </label>
              );
            })}
            <p className="text-xs text-[var(--color-faint)]">
              Reference scripts and product docs live in <strong>Train-onboard-ref</strong> on the server — ask your admin for access.
            </p>
          </div>
        )}
      </Panel>

      <Tip>
        <strong>New team members:</strong> Complete the welcome tour, work through all 11 sales chapters in order, and fill in your pitch worksheet as you go.
        Use the CRM chapter last to connect training to daily workflow.
      </Tip>

      <div className="mt-8 space-y-4">
        {ALL_TRAINING_MODULES.map((mod, idx) => {
          const done = completed.has(mod.id);
          const open = expanded === mod.id;
          const isCrm = mod.id === "crm-tools";
          return (
            <Panel key={mod.id} className={`training-module ${done ? "training-module-done" : ""} ${isCrm ? "training-module-crm" : ""}`}>
              <button
                type="button"
                className="training-module-head"
                onClick={() => setExpanded(open ? null : mod.id)}
                aria-expanded={open}
              >
                <span className="training-module-num">{isCrm ? "★" : idx + 1}</span>
                <span className="flex-1 text-left">
                  <span className="block font-semibold text-[var(--color-navy)]">{mod.title}</span>
                  <span className="mt-0.5 block text-sm text-[var(--color-muted)]">{mod.summary}</span>
                </span>
                <span className="training-module-meta">
                  {done ? <span className="training-badge-done">Done</span> : null}
                  <span className="text-xs text-[var(--color-faint)]">{mod.duration}</span>
                </span>
              </button>

              {open && (
                <div className="training-module-body">
                  <ol className="training-steps">
                    {mod.steps.map((step, si) => (
                      <li key={step.title} className="training-step">
                        <span className="training-step-n">{si + 1}</span>
                        <div>
                          <h4 className="font-semibold text-[var(--color-navy)]">{step.title}</h4>
                          <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">{step.body}</p>
                          {step.tip && (
                            <p className="mt-2 text-sm text-[var(--color-brand)]">
                              <strong>Tip:</strong> {step.tip}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>

                  {mod.pitchSection && (
                    <div className="training-pitch-nudge">
                      <p className="text-sm text-[var(--color-muted)]">
                        <strong className="text-[var(--color-navy)]">Practice:</strong> Update the{" "}
                        <button
                          type="button"
                          className="training-pitch-link"
                          onClick={() => {
                            setPitchOpen(true);
                            document.querySelector(".training-pitch-panel")?.scrollIntoView({ behavior: "smooth" });
                          }}
                        >
                          {PITCH_SECTION_LABELS[mod.pitchSection].title}
                        </button>{" "}
                        section in your pitch worksheet above.
                      </p>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap gap-3 border-t border-[var(--color-line)] pt-4">
                    {mod.route && (
                      <Link to={mod.route}>
                        <Button variant="ghost" type="button">{mod.routeLabel ?? "Try it"} →</Button>
                      </Link>
                    )}
                    {!done && (
                      <Button type="button" onClick={() => toggleComplete(mod.id)}>
                        Mark chapter complete
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-8">
        <h3 className="font-semibold text-[var(--color-navy)]">Need help?</h3>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Contact your Pure Capital admin for credentials, reference materials, or compliance review.
          Public site:{" "}
          <a href="https://purecapital.us" target="_blank" rel="noreferrer" className="text-[var(--color-brand)]">
            purecapital.us
          </a>
        </p>
      </Panel>
    </div>
  );
}
