import { PROJECT_DEMOS } from "./projectDemos";
import { ORGANIZATION } from "./organization";
import { CURRENT_SCOPE } from "./policy";

export const COMPANY = ORGANIZATION;

export type MessageTemplate = { id: string; label: string; subject: string; body: string };

export const MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: "project",
    label: "Start a project",
    subject: "New project enquiry",
    body: "Hi Somnagentics team! I'm [Your Name] from [Business Name]. I'd like to discuss a project. My main business question is: [one line about your goal]. My data is currently in: [spreadsheets / till exports / invoices]. Please share the next steps.",
  },
  {
    id: "diagnostic",
    label: "Book a diagnostic",
    subject: "Diagnostic request",
    body: "Hi Somnagentics team! I'd like to book a free 30-minute scoping call. Name: [Your Name]. Business: [Business Name]. Best time (IST): [e.g. Tue 11:00]. What I want to understand: [e.g. which products drive repeat sales].",
  },
  {
    id: "question",
    label: "Quick question",
    subject: "A quick question",
    body: "Hi Somnagentics team! I have a quick question: [your question here]. You can reach me at [your email or phone]. Thanks!",
  },
];

export type Status = "live" | "soon";

export type Service = {
  slug: string;
  name: string;
  short: string;
  status: Status;
  eta: string;
  icon: string;
  tagline: string;
  summary: string;
  who: string;
  outcomes: string[];
  deliverables: { title: string; detail: string }[];
  process: { step: string; title: string; detail: string; days: string }[];
  specs: [string, string][];
  faqs: { q: string; a: string }[];
  demoUrl?: string;
  demoLabel?: string;
};

export const SERVICES: Service[] = [
  {
    slug: "data-analysis",
    name: "Data Analysis & Dashboards",
    short: "Data Analysis",
    status: "live",
    eta: "Available now",
    icon: "chart",
    tagline: "Know what your numbers are actually telling you.",
    summary:
      "We take the exports you already have — till reports, spreadsheets, booking logs, invoices — and turn them into a clean dataset, a focused dashboard and a written explanation you can act on.",
    who: "Owner-managed businesses with 5-100 staff who have data in several places and no analyst on payroll.",
    outcomes: [
      "One agreed set of numbers everyone in the business trusts",
      "A dashboard built around your questions, not a template",
      "A written read-out that explains what changed and why",
      "A documented data process your team can repeat monthly",
    ],
    deliverables: [
      { title: "Data audit memo", detail: "What you have, what is missing, what can and cannot be answered with it today." },
      { title: "Cleaned dataset", detail: "De-duplicated, date-normalised and consistently labelled, with every transformation logged." },
      { title: "Focused dashboard", detail: "Six to twelve measures that map to real decisions, not a wall of charts." },
      { title: "Written read-out", detail: "Plain-English findings, confidence notes and the limitations in the data." },
      { title: "Handover pack", detail: "A one-page process guide plus a recorded walkthrough for your team." },
    ],
    process: [
      { step: "01", title: "Agree the question", detail: "Agree the scope and relevant data. Do not send personal identity documents, passwords or API keys.", days: "At kickoff" },
      { step: "02", title: "Prepare and analyze", detail: "Clean, process and analyze the supplied records. The estimate depends on the condition of the data.", days: "Clean data: 1-3 days / noisy data: 3-7 days" },
      { step: "03", title: "Present the findings", detail: "Prepare the dashboard and PDF report. A basic dashboard takes an estimated 2-3 days; advanced reporting takes 5-7 days.", days: "By agreed scope" },
      { step: "04", title: "Review and hand over", detail: "A free revision is available within 3 days of delivery. Each revision adds an estimated 1-2 days.", days: "After delivery" },
    ],
    specs: [
      ["Analysis estimate", "Clean: 1-3 days / noisy: 3-7 days"],
      ["Delivery", "Interactive Dashboard + PDF Report"],
      ["Inputs accepted", "CSV, XLSX, Google Sheets, PDF reports"],
      ["Refresh options", "Manual, monthly or quarterly"],
      ["Access model", "You send exports; no system credentials required"],
      ["Retention", "Engagement duration + 90 days"],
    ],
    faqs: [
      { q: "Do you need access to my systems?", a: "No. The standard engagement works from exports you send us. If you later want a scheduled refresh, we agree that separately in writing." },
      { q: "What if my data is messy?", a: "That is normal and it is part of the work. The audit memo states plainly what is usable and what is not before any conclusions are drawn." },
      { q: "Will you tell me what to do?", a: "We present what the data supports, with the confidence level attached. Business decisions stay with you." },
    ],
  },
  {
    slug: "dashboard-building", name: "Dashboard Building", short: "Dashboards", status: "live", eta: "Available now", icon: "dashboard",
    tagline: "A private view of the numbers that matter.",
    summary: "Custom dashboards for sales, customer and operational metrics, delivered as a Streamlit web app through a private link.",
    who: "Small businesses that want a focused view of their sales, customer or operational records.",
    outcomes: ["Metrics selected around your business question", "A private Streamlit dashboard", "A clear view of trends and comparisons", "An agreed review and revision process"],
    deliverables: [
      { title: "Custom dashboard", detail: "A Streamlit web app showing the metrics agreed in the project scope." },
      { title: "Private link", detail: "A private access link. Hosted dashboards are deactivated after the engagement duration plus 90-day retention period." },
      { title: "Review", detail: "A free revision within 3 days of delivery; an estimated 1-2 additional days for each revision." },
    ],
    process: [
      { step: "01", title: "Define the view", detail: "Agree the metrics and data relevant to the dashboard.", days: "At kickoff" },
      { step: "02", title: "Build", detail: "Build and check a basic dashboard. Additional complexity is discussed in the scope.", days: "Basic dashboard: 2-3 days estimated" },
      { step: "03", title: "Review and deliver", detail: "Review the dashboard and deliver a private Streamlit link.", days: "By agreed scope" },
    ],
    specs: [["Delivery", "Streamlit Web App (private link)"], ["Basic dashboard", "2-3 days estimated"], ["Hosted access", "Engagement duration + 90 days"], ["Ownership", "Deliverables become yours upon full payment"]],
    faqs: [{ q: "Is the link permanent?", a: "No. Dashboard and report links are deactivated after the engagement duration plus 90 days, in line with the published retention policy." }, { q: "Who owns the code?", a: "Delivered dashboards and reports become yours upon full payment. Somnagentics retains the underlying analysis logic, code and templates." }],
  },
  {
    slug: "business-reporting", name: "Business Reporting", short: "Reporting", status: "live", eta: "Available now", icon: "document",
    tagline: "The story behind your numbers, clearly written.",
    summary: "Periodic weekly or monthly reports with actionable insights, delivered as PDF reports for your team.",
    who: "Businesses that need a recurring explanation of performance, not just another spreadsheet.",
    outcomes: ["Weekly or monthly reporting agreed to your needs", "A PDF you can review with your team", "Findings tied to business questions", "A clear explanation of source-data limitations"],
    deliverables: [{ title: "PDF reports", detail: "Written findings supported by the analysis and the relevant metrics." }, { title: "Agreed cadence", detail: "Weekly or monthly reporting, depending on your project scope." }, { title: "Review window", detail: "Request a free revision within 3 days of delivery." }],
    process: [{ step: "01", title: "Agree the questions", detail: "Identify what the report needs to explain and the reporting period.", days: "At kickoff" }, { step: "02", title: "Prepare the report", detail: "Analyze the agreed data and write the findings.", days: "Advanced reporting: 5-7 days estimated" }, { step: "03", title: "Deliver and review", detail: "Provide the PDF and review any requested revisions.", days: "+1-2 days per revision" }],
    specs: [["Delivery", "PDF Reports"], ["Cadence", "Weekly / monthly"], ["Advanced reporting", "5-7 days estimated"], ["Retention", "Engagement duration + 90 days"]],
    faqs: [{ q: "Can I request changes after delivery?", a: "A free revision is available within 3 days of delivery. Revisions add an estimated 1-2 days per revision." }, { q: "Are delivered reports refundable?", a: "Reports already delivered are non-refundable under the published service terms." }],
  },
  {
    slug: "marketing-intelligence", name: "Marketing Intelligence", short: "Marketing", status: "live", eta: "Available now", icon: "target",
    tagline: "Measure the marketing you are already paying for.",
    summary: "Campaign spend connected to revenue outcomes, with audience segmentation and honest attribution caveats, so every rupee of ad spend is accounted for.",
    who: "Businesses running paid or email campaigns without a reliable read on what those campaigns return.",
    outcomes: [
      "Spend-to-revenue reporting by channel",
      "Customer segments built from purchase behaviour",
      "Campaign measurement with stated limitations",
      "A test plan you can actually run",
    ],
    deliverables: [
      { title: "Channel report", detail: "Spend, response and revenue contribution by channel, with attribution assumptions written down." },
      { title: "Segment library", detail: "Reusable audience definitions derived from your own transaction history." },
      { title: "Test plan", detail: "A short sequence of measurable campaign experiments with success criteria agreed up front." },
    ],
    process: [
      { step: "01", title: "Audit the spend", detail: "Connect ad platforms and match spend against revenue data.", days: "Days 1-3" },
      { step: "02", title: "Segment and measure", detail: "Build audience segments and attribute revenue with stated assumptions.", days: "Days 3-7" },
      { step: "03", title: "Report and plan", detail: "Deliver the channel report and an agreed test plan for the next cycle.", days: "Days 7-10" },
    ],
    specs: [
      ["Status", "Available now"],
      ["Delivery", "Channel report + segment library + test plan"],
      ["Inputs", "Ad platform exports + revenue data"],
      ["Attribution", "Assumptions always stated in writing"],
    ],
    faqs: [
      { q: "Will you promise a return on ad spend?", a: "No. Attribution is imperfect and we will always state the assumptions behind any figure we show you." },
      { q: "Which platforms do you work with?", a: "Meta Ads, Google Ads and email platforms, using the exports you already have access to." },
    ],
  },
  {
    slug: "ai-agents", name: "AI Agents & Automation", short: "AI Agents", status: "live", eta: "Available now", icon: "bot",
    tagline: "Supervised help for the repetitive work.",
    summary: "Narrow, reviewable automations for routine admin — a clear input, a clear output, and a human who signs off. See our live agentic support assistant in action.",
    who: "Teams losing hours each week to routine, rules-based admin that already follows a written procedure.",
    outcomes: [
      "A shortlist of tasks genuinely worth automating",
      "Agents scoped narrowly enough to be verified",
      "A full action log for every run",
      "An off switch that belongs to you",
    ],
    deliverables: [
      { title: "Automation map", detail: "The candidate tasks, ranked by frequency, risk and clarity of outcome." },
      { title: "Supervised agent", detail: "A single workflow, reviewed by a named person before anything is sent or committed." },
      { title: "Audit log", detail: "Every action recorded, exportable and reversible where technically possible." },
    ],
    process: [
      { step: "01", title: "Map the workflow", detail: "Document the task, its inputs, outputs and failure modes.", days: "Days 1-3" },
      { step: "02", title: "Build the agent", detail: "Build and test the agent against real cases with a human reviewer in the loop.", days: "Days 3-10" },
      { step: "03", title: "Deploy supervised", detail: "Ship with logging, alerts and a kill switch; review weekly.", days: "Days 10-14" },
    ],
    specs: [
      ["Status", "Available now"],
      ["Human review", "Required by design"],
      ["Scope", "One workflow at a time"],
      ["Review", "Human-supervised workflow"],
    ],
    faqs: [
      { q: "Will an agent act without me?", a: "No. A named person reviews output before it leaves your business, and every action is logged." },
      { q: "Is Alyxa one of these agents?", a: "Alyxa is our website guide with a fixed knowledge base. The agents we build for clients are separate, supervised workflows on your own data." },
    ],
  },
  {
    slug: "rag-search", name: "RAG & Semantic Search", short: "RAG Search", status: "live", eta: "Available now", icon: "search",
    tagline: "Answers grounded in your own documents.",
    summary: "Retrieval-augmented search and chatbots that find the relevant passage in your own material and cite it, rather than generating an unsourced answer.",
    who: "Businesses with price lists, policies, contracts or manuals that staff have to search by memory.",
    outcomes: [
      "Answers linked to the source paragraph",
      "Faster onboarding for new staff",
      "A visible gap list where documentation is missing",
      "A clear hand-off when confidence is low",
    ],
    deliverables: [
      { title: "Document index", detail: "A structured index of the material you choose to include, with version tracking." },
      { title: "Grounded search", detail: "A query interface that returns the passage, the document and the date." },
      { title: "Confidence rules", detail: "Defined thresholds below which the system defers to a person." },
    ],
    process: [
      { step: "01", title: "Collect the documents", detail: "Gather the source material and confirm it is current and complete.", days: "Days 1-3" },
      { step: "02", title: "Build the index", detail: "Index the documents and wire up grounded retrieval with citations.", days: "Days 3-8" },
      { step: "03", title: "Test and hand over", detail: "Test against real questions and hand over with confidence rules.", days: "Days 8-12" },
    ],
    specs: [
      ["Status", "Available now"],
      ["Grounding", "Citations required on every answer"],
      ["Fallback", "Defers to a human below confidence threshold"],
      ["Review", "Human-supervised workflow"],
    ],
    faqs: [
      { q: "Does this replace my team?", a: "No. It is designed to shorten the search, not to answer on behalf of a person who is accountable." },
      { q: "What about out-of-date documents?", a: "Version and date are shown with every result, because a confident answer from an old policy is worse than no answer." },
    ],
  },
  {
    slug: "sql-analytics", name: "SQL Analytics", short: "SQL Analytics", status: "live", eta: "Available now", icon: "database",
    tagline: "Useful answers from your structured data.",
    summary: "Database structure analysis, query-based insights and reporting — turning a raw database into answers and reports, with an agent that writes the queries for you.",
    who: "Businesses with structured records that need query-based insights into operations, sales or service activity.",
    outcomes: ["A clear review of the relevant data structure", "Queries focused on agreed business questions", "CSV exports of the analysis", "A summary PDF with the findings"],
    deliverables: [{ title: "Structure analysis", detail: "Review the relevant database structure and the quality of the supplied data." }, { title: "CSV exports", detail: "Query-based findings in an exportable format." }, { title: "Summary PDF", detail: "Written explanations of the analysis, its findings and its limitations." }],
    process: [{ step: "01", title: "Agree the dataset", detail: "Share the structure and relevant exports, not system passwords or API keys.", days: "At kickoff" }, { step: "02", title: "Query and analyze", detail: "Explore the data against agreed questions, with timing based on data quality and scope.", days: "Clean data: 1-3 days / noisy data: 3-7 days" }, { step: "03", title: "Deliver findings", detail: "Provide CSV exports and a summary PDF.", days: "By agreed scope" }],
    specs: [["Delivery", "CSV Exports + Summary PDF"], ["Inputs", "Relevant structured-data exports"], ["Credentials", "Passwords and API keys are not collected"], ["Retention", "Engagement duration + 90 days"]],
    faqs: [{ q: "Can I see a live example?", a: "Our hospital management analysis presentation is available on the Work page as a PowerPoint download." }, { q: "Can I send sensitive health records?", a: "Biometric and health-sensitive data are not collected unless anonymized. Share only what is relevant to the agreed scope." }],
  },
  {
    slug: "machine-learning", name: "Machine Learning & Forecasting", short: "Machine Learning", status: "live", eta: "Available now", icon: "network",
    tagline: "Plan with ranges, not false precision.",
    summary: "Forecasting for demand, stock, cash flow and customer churn, presented with confidence intervals and a clear statement of what the model cannot see.",
    who: "Businesses with at least eighteen months of consistent history that need to plan ahead.",
    outcomes: [
      "Demand and stock outlooks with ranges",
      "Cash-flow scenarios you can stress test",
      "Churn flags before customers leave",
      "Documented model assumptions",
    ],
    deliverables: [
      { title: "Baseline model", detail: "A simple, explainable baseline before anything more complex is considered." },
      { title: "Forecast pack", detail: "Projections with confidence bands and the accuracy achieved on held-back data." },
      { title: "Assumption register", detail: "What the model uses, what it ignores and when it should be retrained." },
    ],
    process: [
      { step: "01", title: "Check the history", detail: "Confirm your history supports a defensible forecast.", days: "Days 1-2" },
      { step: "02", title: "Train and validate", detail: "Train a baseline, validate on held-back data and record accuracy.", days: "Days 2-8" },
      { step: "03", title: "Deliver with ranges", detail: "Deliver forecasts with confidence bands and a plain-English read-out.", days: "Days 8-12" },
    ],
    specs: [
      ["Status", "Available now"],
      ["Minimum history", "Guideline: 18 months"],
      ["Output", "Ranges with confidence bands"],
      ["Evaluation", "Measured on held-back data"],
    ],
    faqs: [
      { q: "How accurate will it be?", a: "We measure it on your own held-back data and report that number honestly. We never quote an accuracy figure we have not measured." },
      { q: "Do I need machine learning at all?", a: "Often not. If a simpler method performs as well, we will tell you and recommend it." },
    ],
  },
];

export const DEMOS = PROJECT_DEMOS.map((project) => ({
  title: project.title, tag: project.category, desc: project.description,
  url: project.url, host: "PowerPoint · MediaFire", icon: project.icon,
}));

export const ENGAGEMENTS = [
  {
    name: "Diagnostic",
    price: "Free",
    scope: "3-7 days",
    summary: "A free trial review: we connect one data source and show you what your data is saying.",
    includes: ["One data source connected", "First live dashboard", "Plain-English read-out", "20-minute walkthrough"],
    best: "First engagement",
    highlight: false,
  },
  {
    name: "Analysis Sprint",
    price: "Fixed fee",
    scope: "3-4 weeks",
    summary: "The full Data Analysis service, from raw exports to a dashboard and a documented handover.",
    includes: ["Everything in Diagnostic", "Cleaned dataset", "Focused dashboard", "Written read-out", "Team walkthrough", "Process documentation"],
    best: "Most businesses",
    highlight: true,
  },
  {
    name: "Ongoing Partner",
    price: "Monthly retainer",
    scope: "Rolling, 30-day notice",
    summary: "A recurring cycle of refreshes, reviews and new questions as they come up.",
    includes: ["Scheduled refreshes", "Quarterly deep-dive", "Priority response", "All live services included"],
    best: "After a first sprint",
    highlight: false,
  },
];

export const SECURITY = [
  { icon: "shield", title: "You control the data", detail: "We work from exports you choose to send. The standard engagement requires no credentials to your systems and no always-on connection." },
  { icon: "database", title: "Minimum necessary", detail: "We ask for the narrowest dataset that answers the question. Fields that are not needed for the analysis should not be sent." },
  { icon: "document", title: "Written scope", detail: "Purpose, retention period and deletion are agreed in writing before any file changes hands." },
  { icon: "clock", title: "Defined retention", detail: "Working files are deleted at the end of the agreed retention window unless you ask us to keep them for a follow-on engagement." },
  { icon: "users", title: "Named access", detail: "A named lead analyst and reviewer. We tell you who has handled your data if you ask." },
  { icon: "info", title: "No model training", detail: "Your business data is not used to train shared or third-party models." },
];

export const SITE_FAQS = [
  { q: "What services are available now?", a: `All of them. Our current scope is ${CURRENT_SCOPE.map((item) => item.name).join(", ")}, available to discuss today.` },
  { q: "How do we start working together?", a: "Start the free 3-7 day trial: we connect one data source and show you what your data is saying. After that, agree a fixed-fee sprint or a monthly retainer." },
  { q: "How long does it take?", a: "The free trial runs 3-7 days. A full Analysis Sprint typically runs three to four weeks from the scoping call." },
  { q: "Do I need to install anything?", a: "No. You send exports; we return dashboards, reports and apps. There is no software for your staff to learn." },
  { q: "Are the demos real?", a: "The four project examples are PowerPoint presentations hosted on MediaFire. They are not interactive applications." },
  { q: "Are the case studies real clients?", a: "The engagement blueprints are illustrative structures that show how the work is run. We do not publish client outcomes without permission, and we will not invent them." },
  { q: "What is Alyxa?", a: "A website assistant with a fixed local knowledge base. It answers questions about our services, runs entirely in your browser and has no access to any business system." },
];

export const ROLES = [
  { title: "Analytics Engineer", type: "Contract · India · Remote", detail: "Data preparation, modelling and dashboard build for small-business engagements.", skills: ["SQL", "Python or R", "Data modelling", "Clear writing"] },
  { title: "Client Lead", type: "Part-time · Remote", detail: "Scoping calls, read-outs and keeping engagements honest about what the data supports.", skills: ["Consulting", "Plain-English communication", "Small-business context"] },
  { title: "Open application", type: "Any · India · Remote", detail: "If you care about making data useful for businesses without analysts, tell us what you would work on.", skills: ["Curiosity", "Judgement", "Craft"] },
];

export const VALUES = [
  { icon: "target", title: "Say what the data supports", detail: "Findings come with confidence attached. If the answer is not in the data, that is the finding." },
  { icon: "document", title: "Show the working", detail: "Every transformation is logged. Anyone should be able to retrace how a number was produced." },
  { icon: "users", title: "Write for the owner", detail: "If a read-out needs an analyst to interpret it, we have not finished the job." },
  { icon: "shield", title: "Small scope, kept promises", detail: "We would rather deliver a bounded piece of work well than sell a transformation programme." },
];

export const TIMELINE = [
  { year: "2026", title: "Founded in India", detail: "Somnagentics is established with one focus: clear, honest analysis and working automations for owner-managed businesses." },
  { year: "2026", title: "Data Analysis launches", detail: "The Diagnostic and Analysis Sprint formats go live - fixed scope, written read-out, no analyst hire required." },
  { year: "2026", title: "All services live", detail: "Marketing intelligence, AI agents, RAG search and machine learning join the service offering." },
  { year: "Next", title: "Deeper automations", detail: "More workflows, more integrations, and longer-range forecasting as client data matures." },
];

export const STATS = [
  { value: "3-7", unit: "days", label: "Free trial" },
  { value: "8", unit: "services", label: "Live today" },
  { value: "4", unit: "projects", label: "Presentations available" },
  { value: "90", unit: "days", label: "Retention, then deleted" },
];

export const TOOLS = [
  { name: "Google Sheets", brand: "sheets" },
  { name: "Square", brand: "square" },
  { name: "Calendly", brand: "calendly" },
  { name: "Gmail", brand: "gmail" },
  { name: "Meta Ads", brand: "meta" },
  { name: "QuickBooks", brand: "quickbooks" },
  { name: "n8n", brand: "n8n" },
  { name: "Zapier", brand: "zapier" },
  { name: "Make", brand: "make" },
  { name: "Agentic AI Automations", brand: "agentic-ai" },
  { name: "FAISS", brand: "faiss" },
  { name: "Code Agent", brand: "code-agent" },
  { name: "Multi-agent", brand: "multi-agent" },
];
