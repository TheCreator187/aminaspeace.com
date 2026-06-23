import { useMemo, useState } from "react";
import {
  calcMca,
  calcTermLoan,
  formatUsd,
  formatUsdPrecise,
} from "../lib/loanCalculator";
import { Button, Input, Panel, SectionTitle, Select, Tip } from "../components/ui";

type Product = "term" | "mca" | "equipment";

export function LoanCalculatorPage() {
  const [product, setProduct] = useState<Product>("term");
  const [principal, setPrincipal] = useState("250000");
  const [rate, setRate] = useState("9.5");
  const [months, setMonths] = useState("60");
  const [factor, setFactor] = useState("1.28");
  const [weeks, setWeeks] = useState("52");

  const termResult = useMemo(() => {
    if (product === "mca") return null;
    return calcTermLoan({
      principal: Number(principal) || 0,
      annualRatePct: Number(rate) || 0,
      termMonths: Number(months) || 0,
    });
  }, [product, principal, rate, months]);

  const mcaResult = useMemo(() => {
    if (product !== "mca") return null;
    return calcMca({
      advance: Number(principal) || 0,
      factorRate: Number(factor) || 0,
      termWeeks: Number(weeks) || 0,
    });
  }, [product, principal, factor, weeks]);

  const summary = useMemo(() => {
    if (product === "mca" && mcaResult) {
      return [
        `MCA advance ${formatUsd(Number(principal))}`,
        `Factor ${factor} → payback ${formatUsd(mcaResult.totalPayback)}`,
        `Cost of capital ${formatUsd(mcaResult.costOfCapital)}`,
        `Est. ${formatUsdPrecise(mcaResult.estWeeklyPayment)}/week (${formatUsdPrecise(mcaResult.estDailyPayment)}/day)`,
      ].join("\n");
    }
    if (termResult) {
      const label = product === "equipment" ? "Equipment / term" : "Business term";
      return [
        `${label} ${formatUsd(Number(principal))} at ${rate}% for ${months} months`,
        `Monthly payment ${formatUsdPrecise(termResult.monthlyPayment)}`,
        `Total interest ${formatUsd(termResult.totalInterest)}`,
        `Total repaid ${formatUsd(termResult.totalPaid)}`,
      ].join("\n");
    }
    return "";
  }, [product, principal, rate, months, factor, weeks, termResult, mcaResult]);

  function copySummary() {
    if (!summary) return;
    void navigator.clipboard.writeText(summary);
  }

  return (
    <div className="mx-auto max-w-4xl">
      <SectionTitle title="Loan calculator">
        Internal estimates for Pure Capital conversations. Not an offer or approval — verify pricing with underwriting.
      </SectionTitle>

      <Tip className="mb-6">
        Use this on calls to quote ballpark payments. Adjust rate and term to show how better pricing wins the deal.
      </Tip>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Panel glow>
          <Select
            label="Product"
            value={product}
            onChange={(e) => setProduct(e.target.value as Product)}
          >
            <option value="term">Business term / SBA-style (amortizing)</option>
            <option value="equipment">Equipment financing (amortizing)</option>
            <option value="mca">Merchant cash advance (factor)</option>
          </Select>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Input
              label={product === "mca" ? "Advance amount" : "Loan amount"}
              type="number"
              min={1000}
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
            />
            {product !== "mca" ? (
              <>
                <Input
                  label="Annual interest rate (%)"
                  type="number"
                  min={0}
                  step={0.1}
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
                <Input
                  label="Term (months)"
                  type="number"
                  min={1}
                  max={360}
                  value={months}
                  onChange={(e) => setMonths(e.target.value)}
                  className="sm:col-span-2"
                />
              </>
            ) : (
              <>
                <Input
                  label="Factor rate"
                  type="number"
                  min={1}
                  step={0.01}
                  value={factor}
                  onChange={(e) => setFactor(e.target.value)}
                  hint="e.g. 1.25 = $1.25 payback per $1 advanced"
                />
                <Input
                  label="Estimated term (weeks)"
                  type="number"
                  min={1}
                  value={weeks}
                  onChange={(e) => setWeeks(e.target.value)}
                />
              </>
            )}
          </div>
        </Panel>

        <Panel className="flex flex-col">
          <h2 className="text-lg font-semibold text-[var(--color-navy)]">Estimate</h2>
          {product !== "mca" && termResult && (
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between border-b border-[var(--color-line)] pb-2">
                <dt className="text-[var(--color-muted)]">Monthly payment</dt>
                <dd className="text-xl font-bold tabular-nums text-[var(--color-brand)]">
                  {formatUsdPrecise(termResult.monthlyPayment)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Total interest</dt>
                <dd className="font-semibold tabular-nums">{formatUsd(termResult.totalInterest)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Total repaid</dt>
                <dd className="font-semibold tabular-nums">{formatUsd(termResult.totalPaid)}</dd>
              </div>
            </dl>
          )}
          {product === "mca" && mcaResult && (
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between border-b border-[var(--color-line)] pb-2">
                <dt className="text-[var(--color-muted)]">Total payback</dt>
                <dd className="text-xl font-bold tabular-nums text-[var(--color-brand)]">
                  {formatUsd(mcaResult.totalPayback)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Cost of capital</dt>
                <dd className="font-semibold tabular-nums">{formatUsd(mcaResult.costOfCapital)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Est. weekly</dt>
                <dd className="font-semibold tabular-nums">{formatUsdPrecise(mcaResult.estWeeklyPayment)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Est. daily</dt>
                <dd className="font-semibold tabular-nums">{formatUsdPrecise(mcaResult.estDailyPayment)}</dd>
              </div>
            </dl>
          )}
          {!termResult && !mcaResult && (
            <p className="mt-4 text-sm text-[var(--color-muted)]">Enter valid amounts to see an estimate.</p>
          )}
          {summary && (
            <div className="mt-auto pt-6">
              <pre className="whitespace-pre-wrap rounded-lg bg-[var(--color-panel-muted)] p-3 text-xs text-[var(--color-text)]">
                {summary}
              </pre>
              <Button type="button" variant="ghost" className="mt-3 w-full" onClick={copySummary}>
                Copy for notes / email
              </Button>
            </div>
          )}
        </Panel>
      </div>

      <Panel className="mt-6 text-xs text-[var(--color-muted)]">
        <strong>Disclaimer:</strong> Illustrative math only. Does not include fees, prepayment, taxes, insurance,
        underwriting exceptions, or holdback schedules. Pure Capital team — do not share as a consumer disclosure
        without compliance review.
      </Panel>
    </div>
  );
}
