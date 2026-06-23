import { type FormEvent, useState } from "react";
import { submitPersonalInquiry } from "../lib/api";
import { Button, Input, Panel, SectionTitle } from "../components/ui";

export function PersonalLoanPage() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [tcpa, setTcpa] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    if (!privacy) {
      setError("Please accept the privacy policy to continue.");
      return;
    }
    setBusy(true);
    try {
      await submitPersonalInquiry({
        full_name: fd.get("full_name"),
        email: fd.get("email"),
        phone: fd.get("phone") || undefined,
        city: fd.get("city") || undefined,
        state: fd.get("state") || undefined,
        loan_purpose: fd.get("loan_purpose") || undefined,
        amount_requested: fd.get("amount") ? Number(fd.get("amount")) : undefined,
        consent_privacy: true,
        consent_marketing: marketing,
        tcpa_consent: tcpa,
      });
      setDone(true);
      e.currentTarget.reset();
      setPrivacy(false);
      setMarketing(false);
      setTcpa(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn’t submit your form. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <SectionTitle title="Personal loan application">
        Public URL: <code className="text-xs">/apply/personal</code> — share with consumers.
        Public form for voluntary inquiries. Share this page link with applicants — nothing here is scraped or purchased.
      </SectionTitle>

      {done ? (
        <Panel className="text-center" glow>
          <p className="text-lg font-semibold text-[var(--color-navy)]">Thank you!</p>
          <p className="mt-2 text-sm text-[var(--color-muted)]">We received your inquiry and will follow up soon.</p>
        </Panel>
      ) : (
        <Panel glow>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input name="full_name" label="Full name" required />
            <Input name="email" label="Email" type="email" required />
            <Input name="phone" label="Phone (optional)" type="tel" />
            <Input name="city" label="City (optional)" />
            <Input name="state" label="State (optional)" maxLength={2} placeholder="TX" />
            <Input name="loan_purpose" label="Loan purpose (optional)" placeholder="Debt consolidation, home repair…" />
            <Input name="amount" label="Amount requested (optional)" type="number" min={1000} hint="USD" />
            <label className="flex gap-2 text-sm text-[var(--color-muted)]">
              <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="mt-1 accent-[var(--color-brand)]" required />
              <span>
                I agree to the <a href="/compliance" className="font-medium text-[var(--color-brand)] hover:underline">privacy policy</a> (required)
              </span>
            </label>
            <label className="flex gap-2 text-sm text-[var(--color-muted)]">
              <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-1 accent-[var(--color-brand)]" />
              <span>Send me marketing emails (optional)</span>
            </label>
            <label className="flex gap-2 text-sm text-[var(--color-muted)]">
              <input type="checkbox" checked={tcpa} onChange={(e) => setTcpa(e.target.checked)} className="mt-1 accent-[var(--color-brand)]" />
              <span>OK to call or text me about this inquiry (optional)</span>
            </label>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Submitting…" : "Submit application"}
            </Button>
          </form>
        </Panel>
      )}
    </div>
  );
}
