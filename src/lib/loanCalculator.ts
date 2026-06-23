/** Client-side loan math for Pure Capital team (estimates only — not a binding offer). */

export type TermLoanInput = {
  principal: number;
  annualRatePct: number;
  termMonths: number;
};

export type TermLoanResult = {
  monthlyPayment: number;
  totalPaid: number;
  totalInterest: number;
};

export type McaInput = {
  advance: number;
  factorRate: number;
  termWeeks: number;
};

export type McaResult = {
  totalPayback: number;
  costOfCapital: number;
  estWeeklyPayment: number;
  estDailyPayment: number;
};

export function calcTermLoan(input: TermLoanInput): TermLoanResult | null {
  const { principal, annualRatePct, termMonths } = input;
  if (principal <= 0 || termMonths <= 0 || annualRatePct < 0) return null;
  const r = annualRatePct / 100 / 12;
  let monthly: number;
  if (r === 0) {
    monthly = principal / termMonths;
  } else {
    const pow = Math.pow(1 + r, termMonths);
    monthly = (principal * r * pow) / (pow - 1);
  }
  const totalPaid = monthly * termMonths;
  return {
    monthlyPayment: monthly,
    totalPaid,
    totalInterest: totalPaid - principal,
  };
}

export function calcMca(input: McaInput): McaResult | null {
  const { advance, factorRate, termWeeks } = input;
  if (advance <= 0 || factorRate < 1 || termWeeks <= 0) return null;
  const totalPayback = advance * factorRate;
  const estWeeklyPayment = totalPayback / termWeeks;
  return {
    totalPayback,
    costOfCapital: totalPayback - advance,
    estWeeklyPayment,
    estDailyPayment: (estWeeklyPayment * 52) / 365,
  };
}

export function formatUsd(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatUsdPrecise(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}
