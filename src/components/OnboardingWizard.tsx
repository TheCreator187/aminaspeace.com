import { useState } from "react";
import { Link } from "react-router-dom";
import { ONBOARDING_SLIDES } from "../content/training";
import { completeOnboarding } from "../lib/onboarding";
import { useAuth } from "../lib/auth";
import { AminaAvatar } from "./AminaAvatar";
import { Button } from "./ui";

type Props = {
  onDone: () => void;
};

export function OnboardingWizard({ onDone }: Props) {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const slide = ONBOARDING_SLIDES[step];
  const isLast = step === ONBOARDING_SLIDES.length - 1;

  function finish() {
    completeOnboarding(user);
    onDone();
  }

  function next() {
    if (isLast) finish();
    else setStep((s) => s + 1);
  }

  return (
    <div className="onboard-overlay" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <div className="onboard-card">
        <div className="onboard-progress" aria-hidden>
          {ONBOARDING_SLIDES.map((s, i) => (
            <span key={s.id} className={`onboard-dot ${i <= step ? "onboard-dot-active" : ""}`} />
          ))}
        </div>

        <div className="onboard-body">
          <div className="onboard-copy">
            <p className="onboard-kicker">Getting started · Step {step + 1} of {ONBOARDING_SLIDES.length}</p>
            <h2 id="onboard-title" className="onboard-title">{slide.title}</h2>
            <p className="onboard-text">{slide.body}</p>
            <ul className="onboard-bullets">
              {slide.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
          <div className="onboard-visual">
            <AminaAvatar size={120} showBadge autoPlay={false} />
          </div>
        </div>

        <div className="onboard-actions">
          <button type="button" className="onboard-skip" onClick={finish}>
            Skip tour
          </button>
          <div className="onboard-actions-main">
            {step > 0 && (
              <Button variant="ghost" type="button" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
            {isLast ? (
              <Link to="/training" onClick={finish}>
                <Button type="button">Open training center</Button>
              </Link>
            ) : (
              <Button type="button" onClick={next}>
                Continue
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
