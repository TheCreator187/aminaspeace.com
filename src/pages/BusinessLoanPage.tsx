import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { submitBusinessInquiry } from "../lib/api";
import { Button, Input, Panel, SectionTitle, Select } from "../components/ui";

export function BusinessLoanPage() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [tcpa, setTcpa] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!privacy) {
      setError("Please accept the privacy policy.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await submitBusinessInquiry({
        business_name: fd.get("business_name"),
        contact_name: fd.get("contact_name"),
        email: fd.get("email"),
        phone: fd.get("phone") || undefined,
        city: fd.get("city") || undefined,
        state: fd.get("state") || undefined,
        industry: fd.get("industry") || undefined,
        loan_purpose: fd.get("loan_purpose") || undefined,
        amount_requested: fd.get("amount") ? Number(fd.get("amount")) : undefined,
        annual_revenue: fd.get("annual_revenue") || undefined,
        time_in_business: fd.get("time_in_business") || undefined,
        product_interest: fd.get("product_interest") || undefined,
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
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell min-h-screen p-6">
      <div className="mx-auto max-w-lg">
        <SectionTitle title="Business financing application">
          For business owners seeking SBA, equipment, MCA, or commercial financing. Your information goes directly to our team.
        </SectionTitle>
        {done ? (
          <Panel glow className="text-center">
            <p className="text-lg font-semibold text-[var(--color-navy)]">Application received</p>
            <p className="mt-2 text-sm text-[var(--color-muted)]">A Pure Capital specialist will contact you soon.</p>
            <Link to="/login" className="mt-4 inline-block text-sm text-[var(--color-brand)]">Team login →</Link>
          </Panel>
        ) : (
          <Panel glow>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input name="business_name" label="Business name" required />
              <Input name="contact_name" label="Your name" required />
              <Input name="email" label="Email" type="email" required />
              <Input name="phone" label="Phone" type="tel" />
              <Input name="city" label="City" />
              <Input name="state" label="State" maxLength={2} placeholder="TX" />
              <Input name="industry" label="Industry" placeholder="Restaurant, construction…" />
              <Select name="product_interest" label="Financing type">
                <option value="">Select…</option>
                <option value="sba">SBA / term loan</option>
                <option value="mca">Merchant cash advance</option>
                <option value="equipment">Equipment</option>
                <option value="real_estate">Commercial real estate</option>
                <option value="working_capital">Working capital</option>
              </Select>
              <Input name="loan_purpose" label="Use of funds" placeholder="Expansion, inventory, payroll…" />
              <Input name="amount" label="Amount needed ($)" type="number" min={5000} />
              <Input name="annual_revenue" label="Approx. annual revenue" placeholder="e.g. $500k–$1M" />
              <Input name="time_in_business" label="Time in business" placeholder="e.g. 3 years" />
              <label className="flex gap-2 text-sm">
                <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="mt-1 accent-[var(--color-brand)]" required />
                <span>I agree to the <Link to="/compliance" className="text-[var(--color-brand)] hover:underline">privacy policy</Link> (required)</span>
              </label>
              <label className="flex gap-2 text-sm text-[var(--color-muted)]">
                <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-1 accent-[var(--color-brand)]" />
                <span>Marketing emails (optional)</span>
              </label>
              <label className="flex gap-2 text-sm text-[var(--color-muted)]">
                <input type="checkbox" checked={tcpa} onChange={(e) => setTcpa(e.target.checked)} className="mt-1 accent-[var(--color-brand)]" />
                <span>OK to call/text about my application (optional)</span>
              </label>
              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting…" : "Submit application"}</Button>
            </form>
          </Panel>
        )}
      </div>
    </div>
  );
}
