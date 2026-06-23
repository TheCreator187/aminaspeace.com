/** Loan-type detection aligned with backend loan_catalog.py */

export const LOAN_TYPE_LABELS: Record<string, string> = {
  sba: "SBA",
  mca: "MCA",
  equipment: "Equipment",
  real_estate: "CRE",
  working_capital: "Working capital",
  line_of_credit: "Line of credit",
  bridge: "Bridge",
  invoice_factoring: "Invoice / AR",
  startup: "Startup",
  personal_business: "Business loan",
  construction: "Construction",
  franchise: "Franchise",
  personal: "Personal loan",
};

const LOAN_PATTERNS: { id: string; re: RegExp }[] = [
  { id: "sba", re: /\b(sba(?:\s+7\s*\(\s*a\s*\)|504|express|microloan)?|small business administration|sba loan)\b/gi },
  { id: "mca", re: /\b(merchant cash advance|mca\b|revenue.?based financing)\b/gi },
  { id: "equipment", re: /\b(equipment financing|equipment lease|machinery financing)\b/gi },
  { id: "real_estate", re: /\b(commercial mortgage|commercial real estate|cre loan)\b/gi },
  { id: "working_capital", re: /\b(working capital|payroll funding|inventory financing|cash flow loan)\b/gi },
  { id: "line_of_credit", re: /\b(line of credit|revolving credit|business loc)\b/gi },
  { id: "bridge", re: /\b(bridge loan|bridge financing|short.?term commercial loan)\b/gi },
  { id: "invoice_factoring", re: /\b(invoice factoring|accounts receivable financing|ar financing)\b/gi },
  { id: "startup", re: /\b(startup funding|seed capital|growth capital)\b/gi },
  { id: "personal_business", re: /\b(business loan|small business loan|term loan)\b/gi },
  { id: "construction", re: /\b(construction loan|builder financing|contractor)\b/gi },
  { id: "personal", re: /\b(personal loan|consumer loan|debt consolidation|home improvement loan|unsecured personal loan)\b/gi },
  { id: "franchise", re: /\b(franchise financing|franchise loan)\b/gi },
];

export function detectLoanTypes(text: string, paths: string[] = []): string[] {
  const found: string[] = [];
  const pathBlob = paths.join(" ").toLowerCase();
  for (const { id, re } of LOAN_PATTERNS) {
    if (re.test(text)) {
      found.push(id);
      re.lastIndex = 0;
      continue;
    }
    re.lastIndex = 0;
    if (pathBlob.includes(id.replace(/_/g, "-")) || pathBlob.includes(id.replace(/_/g, " "))) {
      found.push(id);
    }
  }
  return [...new Set(found)].slice(0, 8);
}

export function loanTypeLabel(id: string): string {
  return LOAN_TYPE_LABELS[id] ?? id.replace(/_/g, " ");
}
