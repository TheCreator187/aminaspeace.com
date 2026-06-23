import { useMemo, useState } from "react";
import { useAuth } from "../lib/auth";
import {
  PSF_DEFAULTS,
  buildPsfAgreement,
  buildPsfClientEmail,
  buildPsfSummaryLine,
  calcPsfAmount,
  type PsfFormInput,
  type PsfProduct,
} from "../lib/psfGenerator";
import { formatUsd } from "../lib/loanCalculator";
import { Button, Input, Panel, SectionTitle, Select, Tip } from "../components/ui";

type Tab = "agreement" | "email";

function loadRepDefaults(username: string | null): Partial<PsfFormInput> {
  if (!username) return {};
  return { repName: username };
}

export function PsfGeneratorPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("agreement");
  const [form, setForm] = useState<PsfFormInput>(() => ({
    ...PSF_DEFAULTS,
    ...loadRepDefaults(user),
  }));
  const [copied, setCopied] = useState(false);

  const agreement = useMemo(() => buildPsfAgreement(form), [form]);
  const email = useMemo(() => buildPsfClientEmail(form), [form]);
  const preview = tab === "agreement" ? agreement : email;
  const psfEstimate = calcPsfAmount(form.projectedFundingAmount, form.psfPercent);

  function patch<K extends keyof PsfFormInput>(key: K, value: PsfFormInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function numPatch(key: "projectedFundingAmount" | "psfPercent" | "reviewDays", raw: string) {
    const n = raw === "" ? 0 : Number(raw);
    patch(key, Number.isFinite(n) ? n : 0);
  }

  async function copyPreview() {
    await navigator.clipboard.writeText(preview);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function downloadTxt() {
    const name = (form.businessLegalName.trim() || "psf-draft").replace(/[^\w.-]+/g, "-");
    const blob = new Blob([preview], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}-${tab === "agreement" ? "psf-agreement" : "psf-email"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function printPreview() {
    const w = window.open("", "_blank", "noopener,noreferrer");
    if (!w) return;
    const title = tab === "agreement" ? "PSF Agreement" : "PSF Client Email";
    w.document.write(
      `<!DOCTYPE html><html><head><title>${title}</title><style>
        body { font-family: Georgia, serif; max-width: 720px; margin: 2rem auto; line-height: 1.55; color: #111; }
        pre { white-space: pre-wrap; font-family: inherit; font-size: 14px; }
      </style></head><body><pre>${preview.replace(/</g, "&lt;")}</pre></body></html>`,
    );
    w.document.close();
    w.focus();
    w.print();
  }

  return (
    <div className="psf-generator mx-auto max-w-6xl">
      <SectionTitle title="PSF generator">
        Build a Professional Service Fee agreement draft and client email for Pure Capital files. Have counsel review before sending.
      </SectionTitle>

      <Tip className="mb-6">
        <strong>Workflow:</strong> Fill client details → preview agreement → print or download → send with your DocuSign/PDF process.
        Estimated fee: <strong>{buildPsfSummaryLine(form)}</strong>
      </Tip>

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={`psf-tab ${tab === "agreement" ? "psf-tab-active" : ""}`}
          onClick={() => setTab("agreement")}
        >
          Agreement
        </button>
        <button
          type="button"
          className={`psf-tab ${tab === "email" ? "psf-tab-active" : ""}`}
          onClick={() => setTab("email")}
        >
          Client email
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(280px,1fr)_1.2fr]">
        <Panel glow className="psf-form-panel">
          <h3 className="psf-form-heading">Client & file</h3>
          <div className="grid gap-3">
            <Input label="Agreement date" type="date" value={form.agreementDate} onChange={(e) => patch("agreementDate", e.target.value)} />
            <Input label="Business legal name" value={form.businessLegalName} onChange={(e) => patch("businessLegalName", e.target.value)} required />
            <Input label="DBA (optional)" value={form.dba} onChange={(e) => patch("dba", e.target.value)} />
            <Input label="Street address" value={form.businessAddress} onChange={(e) => patch("businessAddress", e.target.value)} />
            <Input label="City, state, ZIP" value={form.cityStateZip} onChange={(e) => patch("cityStateZip", e.target.value)} />
            <Input label="Owner / signer name" value={form.ownerName} onChange={(e) => patch("ownerName", e.target.value)} />
            <Input label="Signer title" value={form.ownerTitle} onChange={(e) => patch("ownerTitle", e.target.value)} />
            <Input label="Owner email" type="email" value={form.ownerEmail} onChange={(e) => patch("ownerEmail", e.target.value)} />
            <Input label="Owner phone" type="tel" value={form.ownerPhone} onChange={(e) => patch("ownerPhone", e.target.value)} />
          </div>

          <h3 className="psf-form-heading mt-6">Funding & PSF</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Product" value={form.product} onChange={(e) => patch("product", e.target.value as PsfProduct)}>
              <option value="loc">Line of credit</option>
              <option value="term">Term loan</option>
              <option value="mca">MCA</option>
              <option value="equipment">Equipment</option>
              <option value="real_estate">Real estate</option>
              <option value="other">Other</option>
            </Select>
            <Input
              label="Projected funding ($)"
              type="number"
              min={0}
              step={1000}
              value={String(form.projectedFundingAmount || "")}
              onChange={(e) => numPatch("projectedFundingAmount", e.target.value)}
            />
            <Input
              label="PSF rate (%)"
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={String(form.psfPercent)}
              onChange={(e) => numPatch("psfPercent", e.target.value)}
            />
            <Input
              label="Offer review (days)"
              type="number"
              min={1}
              max={60}
              value={String(form.reviewDays)}
              onChange={(e) => numPatch("reviewDays", e.target.value)}
            />
          </div>
          <p className="mt-2 text-sm font-medium text-[var(--color-brand)]">
            Estimated PSF: {formatUsd(psfEstimate)}
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm text-[var(--color-navy)]">
            <input
              type="checkbox"
              checked={form.includeAchClause}
              onChange={(e) => patch("includeAchClause", e.target.checked)}
            />
            Include one-time ACH clause (after funding)
          </label>

          <h3 className="psf-form-heading mt-6">Your rep info</h3>
          <div className="grid gap-3">
            <Input label="Rep name" value={form.repName} onChange={(e) => patch("repName", e.target.value)} />
            <Input label="Rep email" type="email" value={form.repEmail} onChange={(e) => patch("repEmail", e.target.value)} />
            <Input label="Rep phone" type="tel" value={form.repPhone} onChange={(e) => patch("repPhone", e.target.value)} />
          </div>
        </Panel>

        <div className="psf-preview-wrap">
          <div className="psf-preview-toolbar">
            <Button type="button" variant="ghost" onClick={copyPreview}>
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button type="button" variant="ghost" onClick={downloadTxt}>
              Download .txt
            </Button>
            <Button type="button" onClick={printPreview}>
              Print / PDF
            </Button>
          </div>
          <Panel className="psf-preview-panel">
            <pre className="psf-preview-text">{preview}</pre>
          </Panel>
        </div>
      </div>
    </div>
  );
}
