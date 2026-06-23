export type TrainingStep = {
  title: string;
  body: string;
  tip?: string;
};

export type TrainingModule = {
  id: string;
  title: string;
  summary: string;
  duration: string;
  route?: string;
  routeLabel?: string;
  steps: TrainingStep[];
  /** When true, module includes a pitch worksheet section in the UI */
  pitchSection?: keyof PitchSections;
};

export type PitchSections = {
  opening: string;
  qualifying: string;
  productFit: string;
  featuresBenefits: string;
  close: string;
};

export const PITCH_SECTION_LABELS: Record<keyof PitchSections, { title: string; placeholder: string }> = {
  opening: {
    title: "Your opening & hook",
    placeholder:
      "Write your intro: who you are, why you're calling, and how you open the conversation with energy…",
  },
  qualifying: {
    title: "Qualifying questions",
    placeholder:
      "List the questions you ask to understand revenue, credit, time in business, current positions, and funding goals…",
  },
  productFit: {
    title: "Product recommendation",
    placeholder:
      "How do you match MCA, LOC, SBA, real estate, or cards to what the client told you? Include your pivot language…",
  },
  featuresBenefits: {
    title: "Features → benefits",
    placeholder:
      "For your go-to product: translate features (rate, term, speed, docs) into what it means for the client's business…",
  },
  close: {
    title: "Close & follow-up",
    placeholder:
      "Your ask for documents, timeline, PSF explanation if needed, and how you follow up until funded…",
  },
};

export const TRAINING_MODULES: TrainingModule[] = [
  {
    id: "our-products",
    title: "Our Products",
    summary: "Know every Pure Capital offering — qualifications, docs, and when to recommend each.",
    duration: "12 min",
    route: "/calculator",
    routeLabel: "Open calculator",
    steps: [
      {
        title: "Merchant Cash Advances (MCA)",
        body: "Best for businesses with steady daily sales but limited credit or collateral. Revenue-based — repayment ties to sales (daily, weekly, or bi-weekly). Typical range: factor 1.20–1.49, often 19–49% equivalent cost. Most lenders want 6–12+ months in business. Required docs: application, 3–4 months business bank statements, articles of incorporation. Fund quickly — often within hours once docs are in.",
        tip: "Position MCA as flexible and fast, not as a long-term loan replacement.",
      },
      {
        title: "Business Lines of Credit (LOC)",
        body: "Flexible revolving access — pay interest only on what you draw. Option 1: 10-year term, online portal, $350K+ annual gross, 680+ FICO, rate Prime + 2–4%, no more than $100K loss on tax return. Option 2: up to 36 months, $204K+ annual gross, 551 FICO (restaurant/hospitality) or 601 (other industries), rate + 1.5–3% per draw. Timeline: typically 2–5 weeks. Docs: application, 3–4 months bank statements, articles, most recent business tax return, LOC questionnaire, and often a Professional Service Fee (PSF) agreement.",
      },
      {
        title: "Low-interest business credit cards",
        body: "Strong option for short-term expenses and everyday purchases when the owner has 700+ FICO and $50K+ personal income. Docs: application and last 2 years personal tax returns. Funding in about 7–10 business days.",
      },
      {
        title: "Real estate & asset-based financing",
        body: "Uses equity in property or equipment as additional security. Prime options around Prime + 2.4% on funds used; subprime and hard-money alternatives for tougher files (18–27% annual, 2–4 weeks). Docs: application, 3–6 months bank statements, mortgage statement or deed, asset worksheet. Also explore fix & flip, purchase, refi, and sale-leaseback — see reference docs in Train-onboard-ref.",
      },
      {
        title: "SBA loans",
        body: "Government-backed, lower-cost long-term capital. SBA Bolt: 600 personal score, $100K+ gross, up to $200K. SBA Express: 650+, $250K+ gross, up to $450K. SBA 7(a): 680+, up to $5M with collateral — 2+ years in business, clean liens/bankruptcies. Rates roughly Prime + 2.25–4.75%. Longer process but best economics for qualified borrowers.",
      },
      {
        title: "Your product cheat sheet",
        body: "Before every call, know: minimum revenue, FICO floor, time in business, speed to fund, and required docs for the product you plan to pitch. If the file doesn't fit one product, pivot — don't force a square peg. Use the calculator to illustrate payments; always label numbers as estimates until underwriting confirms.",
      },
    ],
  },
  {
    id: "pitching-selling",
    title: "Pitching and Selling",
    summary: "Structure your call, control the conversation, and build your own repeatable pitch.",
    duration: "10 min",
    pitchSection: "opening",
    steps: [
      {
        title: "Open with purpose and permission",
        body: "Reference a prior touch or reason for the call. Example pattern from our scripts: greet by name, state your company, remind them why you're reaching out, and ask for a minute. \"Do you have a minute to speak?\" — never launch into product before they agree.",
      },
      {
        title: "Establish credibility quickly",
        body: "We provide funding for businesses — MCA, consolidations, lines of credit, term options, and real estate. We determine the best fit once we understand their ask. Lead with breadth, then narrow based on their answers.",
      },
      {
        title: "Find the \"ask\" early",
        body: "Ask for their magic number: \"Is there a particular dollar amount that would be beneficial right now? Over $100K, under $100K?\" The amount drives product selection and urgency.",
        tip: "Write your own opening in the Pitch worksheet below — practice it out loud until it sounds natural, not scripted.",
      },
      {
        title: "Transition to qualification",
        body: "After the ask, move to credit, average daily balance, gross revenue, current positions, and any derogatory marks. You're not interrogating — you're diagnosing so you can recommend the right path.",
      },
      {
        title: "Pre-qualify with confidence",
        body: "Once you have basics: \"Based on this information we can definitely help you acquire funding.\" State a range and term band, then explain next steps — application, bank statements, and timeline to offer.",
      },
    ],
  },
  {
    id: "client-needs",
    title: "Understanding Client Needs For Funding",
    summary: "Use strategic questions to uncover goals, pain, and the full picture of the file.",
    duration: "8 min",
    pitchSection: "qualifying",
    route: "/crm",
    routeLabel: "Log notes in Pipeline",
    steps: [
      {
        title: "Start with goals, not products",
        body: "Ask: What are your primary financial goals right now? What would you consider the ideal financial solution? Let them talk — the product you had in mind may not be what they actually need.",
      },
      {
        title: "Business fundamentals",
        body: "How long has the business been open? Average monthly revenue? Is the business seasonal? Negative days in the account — if yes, how many on average? These answers predict cash-flow stress and MCA vs LOC fit.",
      },
      {
        title: "Credit and existing debt",
        body: "Credit score — if low, ask why (collections, medical, slow pay?). Outstanding MCAs or business loans: amounts, payment frequency, defaults? Challenges with prior funding? This surfaces the \"bad\" early so you're not surprised at submission.",
      },
      {
        title: "Assets and collateral",
        body: "Equipment? Real estate? Type, balance, value, purchase date/price, rental vs primary vs business use? Asset-based paths can save deals that don't qualify on cash flow alone.",
      },
      {
        title: "Document the full scope",
        body: "Your job is the good, the bad, and the ugly — capture it in Pipeline notes so underwriting and follow-up calls stay aligned. Incomplete discovery wastes everyone's time.",
        tip: "Build your qualifying question list in the Pitch worksheet — keep it on your desk during live calls.",
      },
    ],
  },
  {
    id: "credit-revenue",
    title: "The Importance of Credit Scores and Revenue",
    summary: "How FICO and gross income gate products — and how to read a file at a glance.",
    duration: "7 min",
    steps: [
      {
        title: "Revenue is the engine",
        body: "MCA leans on gross sales and daily deposits. LOC tiers start around $204K–$350K+ annual gross depending on program. SBA Express wants $250K+; 7(a) scales higher. Always confirm gross vs net — tax return and bank statements should tell the same story.",
      },
      {
        title: "Credit score thresholds (quick reference)",
        body: "MCA: no hard minimum — sales matter more. LOC: 551–601+ by industry, 680+ for premium 10-year lines. Business cards: 700+. SBA: 600–680+ by program. Real estate prime: often 650+. Hard money/subprime fills gaps below bank thresholds.",
      },
      {
        title: "Average daily balance & negative days",
        body: "Low balances and frequent negative days signal MCA remittance risk or need for consolidation. Ask before you promise speed — a file that looks good on revenue may fail on cash-flow pattern.",
      },
      {
        title: "Match score + revenue to product",
        body: "High revenue + strong FICO → LOC or SBA. Strong sales + weaker credit → MCA or asset-based. Strong personal credit + moderate business → cards or personal-backed programs. Never pitch a product the numbers can't support.",
        tip: "Use the calculator to show payment impact when credit tier affects rate — visuals build trust.",
      },
    ],
  },
  {
    id: "communication-energy",
    title: "Effective Communication and Energy in Sales",
    summary: "Tone, pace, and presence that keep prospects engaged and trusting.",
    duration: "6 min",
    steps: [
      {
        title: "Energy matches the moment",
        body: "Morning calls need warmth and clarity, not monotone reading. Smile when you talk — it carries through the phone. Urgent files need calm confidence, not panic.",
      },
      {
        title: "Listen more than you pitch",
        body: "Pause after questions. Repeat back key numbers (\"So you're looking at roughly $150K for inventory — did I get that right?\"). Clients fund people they feel heard by.",
      },
      {
        title: "Plain language over jargon",
        body: "Say \"line of credit\" not \"revolving facility.\" Explain factor rates as \"cost of funds over the term,\" not Wall Street vocabulary. Our Product Knowledge docs use education-first language — borrow that style.",
      },
      {
        title: "Handle silence",
        body: "After you ask for the ask or for documents, stop talking. Silence often means they're thinking or checking something — rushing fills the space with doubt.",
      },
      {
        title: "Confirm next step before hanging up",
        body: "Email confirmed, docs list repeated, timeline set. Send a recap email the same day — professionalism compounds.",
      },
    ],
  },
  {
    id: "low-credit-urgency",
    title: "Navigating Low Credit Scores and Urgency",
    summary: "Pivot products, manage expectations, and move fast without overpromising.",
    duration: "8 min",
    steps: [
      {
        title: "Diagnose why credit is low",
        body: "Medical, divorce, COVID slowdown, one bad season — context matters for story and for product choice. Defaults and open bankruptcies are different from a 580 with clean recent history.",
      },
      {
        title: "Agree to disagree on expensive options",
        body: "If MCA math doesn't fit their margin (e.g., 19% over 9 months in a low-margin industry), acknowledge it honestly. Pivot: \"You need capital for X — let's look at LOC or asset-based if we can improve the economics.\"",
      },
      {
        title: "Urgency without pressure",
        body: "Merchant financials change monthly — speed matters, but never skip disclosure. \"Once we have your application and three months of statements, we can often have an offer within hours\" is factual for MCA; LOC needs the longer timeline upfront.",
      },
      {
        title: "Consolidation and stacking",
        body: "Multiple MCAs may need consolidation or a structured payoff. Map current positions: amount, payment, frequency, remaining balance. Stacking without a plan fails — be the advisor who sees the whole picture.",
      },
      {
        title: "Asset and real estate saves",
        body: "When FICO blocks bank products, equity in property or equipment can unlock asset-based or hard-money paths. Always ask the asset questions — they're easy to skip and costly to miss.",
        tip: "See PSF rebuttal and qualifying scripts in Train-onboard-ref/Scripts for word-for-word objection handling.",
      },
    ],
  },
  {
    id: "loc-features",
    title: "Key Features of Bank Lines of Credit",
    summary: "Deep dive on LOC structure, draws, PSF, and how to sell revolving access.",
    duration: "9 min",
    route: "/calculator",
    routeLabel: "Model LOC draws",
    steps: [
      {
        title: "Revolving vs term lump sum",
        body: "A LOC is flexible — access a limit, pay interest only on what you use, redraw as you repay. Contrast with MCA (fixed remittance) and term loans (fully amortizing from day one).",
      },
      {
        title: "Program tiers",
        body: "Premium 10-year: higher bar ($350K gross, 680 FICO), Prime + 2–4%, online portal for draws. Shorter 36-month program: lower revenue floor, industry-specific FICO floors, +1.5–3% per draw. Know which tier you're pre-selling before you quote rate.",
      },
      {
        title: "Documentation package",
        body: "Application, 3–4 months bank statements, articles, business tax return, LOC questionnaire, driver's license, voided check, proof of ownership (K1 or Schedule C). PSF agreement often required before official offer stage — explain why (see module on closing).",
      },
      {
        title: "Timeline honesty",
        body: "Bank approval typically 2–5 weeks. Don't compete with MCA on speed — compete on cost of capital and flexibility over years.",
      },
      {
        title: "Selling the portal and redraw",
        body: "For growth businesses: inventory, payroll gaps, opportunistic purchases — \"You don't have to take it all at once.\" Use Prime + spread language; avoid guaranteeing exact rate until offer is in hand.",
      },
    ],
  },
  {
    id: "building-rapport",
    title: "Building Rapport With Clients",
    summary: "Trust, follow-through, and relationships that produce referrals and renewals.",
    duration: "6 min",
    steps: [
      {
        title: "You're a partner, not a ticket clerk",
        body: "Use their name. Reference details from earlier calls. Remember their industry and what they're funding — nothing kills rapport like asking the same question twice.",
      },
      {
        title: "Transparency builds loyalty",
        body: "When a file is weak, say so with a path forward. When PSF or ACH makes them nervous, walk through protections (performance-based, capped at 10%, 14-day review, no obligation to accept offer). Our PSF rebuttal doc is your template.",
      },
      {
        title: "Respect their advisors",
        body: "Encourage accountant or lawyer review. Offer a three-way call. Professionals who trust you send repeat clients.",
      },
      {
        title: "Pipeline discipline = rapport",
        body: "Log every call in CRM. Hit promised follow-up dates. A client who gets a call when you said they'd get a call trusts you with six-figure decisions.",
        tip: "After funding, one check-in at 30 days — \"How's the capital working for you?\" — generates referrals.",
      },
    ],
  },
  {
    id: "mca-vs-loans",
    title: "Understanding MCA's Vs Loans",
    summary: "When to sell revenue-based advances vs term debt, LOC, or SBA.",
    duration: "8 min",
    route: "/calculator",
    routeLabel: "Compare MCA vs term",
    steps: [
      {
        title: "MCA: sale of future receivables",
        body: "Not a bank loan — no collateral, focus on business health: gross sales, industry, time in business. Repayment flexes with revenue (daily/weekly). Higher cost, faster access, more tolerance for credit blemishes.",
      },
      {
        title: "Term loans & SBA: amortized debt",
        body: "Fixed schedule, lower APR when qualified, longer commitment. Better for expansion, equipment, and multi-year ROI. Longer underwriting, stricter docs.",
      },
      {
        title: "LOC: revolving working capital",
        body: "Best for recurring needs and seasonal swings — not a one-time lump for a single project unless draw discipline is clear.",
      },
      {
        title: "Side-by-side talk track",
        body: "\"MCA gets you funded fast based on your sales; a LOC costs less per dollar but takes weeks and needs stronger credit. SBA is cheapest long-term but slowest.\" Match structure to their timeline and math.",
      },
      {
        title: "Never mislabel",
        body: "Calling an MCA a \"loan\" creates compliance and expectation problems. Be accurate — clients respect honesty.",
        tip: "Use calculator MCA mode vs term mode on the same call to show the tradeoff visually.",
      },
    ],
  },
  {
    id: "features-benefits",
    title: "The Importance of Features and Benefits",
    summary: "Translate product specs into outcomes the owner cares about.",
    duration: "7 min",
    pitchSection: "featuresBenefits",
    steps: [
      {
        title: "Feature → benefit formula",
        body: "Every feature gets \"which means…\" — Feature: Prime + 2% LOC. Benefit: \"You keep more margin on every draw than a daily MCA remittance.\" Feature: No collateral MCA. Benefit: \"You don't put your home on the line to get working capital this week.\"",
      },
      {
        title: "Speed as a benefit",
        body: "Hours-to-offer on MCA isn't just fast — it means they can capture inventory, make payroll, or win a contract before a competitor.",
      },
      {
        title: "Cost as a benefit",
        body: "SBA's lower rate isn't a number — it's \"more capital stays in the business for hiring and equipment over ten years.\"",
      },
      {
        title: "PSF as total-cost benefit",
        body: "10% PSF on success vs competitors' junk fees over 5–10 years can mean $10K+ saved — no monthly processing minimums, 0% interchange positioning when applicable. Tie fee to outcome, not mystery.",
      },
      {
        title: "Build your benefit bank",
        body: "For each product you sell most, write 5 feature→benefit pairs in the Pitch worksheet. Drill until benefits roll off the tongue without thinking.",
      },
    ],
  },
  {
    id: "closing-followup",
    title: "Closing the Deal and Following Up",
    summary: "Document collection, PSF, offer review, and persistence that gets files funded.",
    duration: "9 min",
    pitchSection: "close",
    route: "/applications",
    routeLabel: "Check applications",
    steps: [
      {
        title: "The close is clarity, not pressure",
        body: "Summarize: product, estimated amount/range, docs needed, and what happens when they send them. \"What's a good email, and how soon can you get statements back?\"",
      },
      {
        title: "Standard doc checklist",
        body: "Application (link in signature), 3 months bank statements plus MTD if applicable, driver's license, voided check, proof of ownership. LOC adds questionnaire and PSF. Real estate adds mortgage/deed and asset worksheet.",
      },
      {
        title: "PSF and offer stage",
        body: "PSF is signed before formal offer — performance-based, 10% cap on funded amount, 14-day review window, no obligation to accept. ACH streamlines the one-time fee after funding lands — address \"blank check\" fears with the three protections from our rebuttal script.",
      },
      {
        title: "Follow-up cadence",
        body: "Day 0: recap email with links. Day 1–2: text or call if no docs. Day 3–5: value-add follow-up (not \"just checking in\"). Escalate urgency only when their deadline is real.",
      },
      {
        title: "After the fund",
        body: "Mark Pipeline Won. Thank-you note. 30-day check-in. Ask for referrals when timing is right. Renewals and LOC redraws are easier than cold calls.",
        tip: "Save your closing script in the Pitch worksheet — consistency beats improvisation on doc asks.",
      },
    ],
  },
];

/** CRM quick-start — shown after core sales chapters */
export const CRM_TRAINING_MODULE: TrainingModule = {
  id: "crm-tools",
  title: "Using the CRM (Find leads → Pipeline → Calculator)",
  summary: "Where training meets daily workflow — discovery, notes, and math in one workspace.",
  duration: "5 min",
  route: "/finder",
  routeLabel: "Open Find leads",
  steps: [
    {
      title: "Find leads",
      body: "Search by state or city. Enrichment surfaces owner contacts and loan signals. Export emails and save to Pipeline.",
    },
    {
      title: "Pipeline",
      body: "Stages from New to Won/Lost. Log every call, credit note, and follow-up date — your rapport and compliance trail.",
    },
    {
      title: "Calculator & applications",
      body: "Run term and MCA math live. Monitor purecapital.us applications for inbound high-intent leads.",
    },
  ],
};

export const ALL_TRAINING_MODULES: TrainingModule[] = [...TRAINING_MODULES, CRM_TRAINING_MODULE];

export const ONBOARDING_SLIDES = [
  {
    id: "welcome",
    title: "Welcome to Pure Capital",
    body: "Your sales training hub — learn every product, build your own pitch, and use the CRM to find and close deals.",
    bullets: ["11 sales chapters", "Personal pitch worksheet", "Progress saved per user"],
  },
  {
    id: "products",
    title: "Master the product lineup",
    body: "MCA, lines of credit, SBA, real estate, asset-based, and business credit cards — each with clear qualifications and docs.",
    bullets: ["When to recommend each", "Credit & revenue thresholds", "Reference Train-onboard-ref"],
  },
  {
    id: "pitch",
    title: "Build your sales pitch",
    body: "Training walks you through opening, qualifying, features vs benefits, and closing. Save your script in the Pitch worksheet on the Training page.",
    bullets: ["Opening & hook", "Qualifying questions", "Close & follow-up"],
  },
  {
    id: "crm",
    title: "Work deals in the CRM",
    body: "Find business owners statewide, enrich contacts, track pipeline stages, and run calculator math on live calls.",
    bullets: ["Find leads by state/city", "Pipeline notes & stages", "Calculator on calls"],
  },
  {
    id: "training",
    title: "Start with Our Products",
    body: "Open Training in the sidebar and work through each chapter in order. Mark complete as you go — replay anytime.",
    bullets: ["11 core chapters + CRM guide", "Pitch saved on this device", "Replay welcome tour anytime"],
  },
] as const;
