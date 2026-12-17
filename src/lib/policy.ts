import { ORGANIZATION } from "./organization";

export const POLICY_DATE = "September 8, 2026";

export const CURRENT_SCOPE = [
  { name: "Data Analysis", description: "Cleaning, processing, and analyzing business transaction data", delivery: "Interactive Dashboard + PDF Report" },
  { name: "Dashboard Building", description: "Custom dashboards for sales, customer, and operational metrics", delivery: "Streamlit Web App (private link)" },
  { name: "Business Reporting", description: "Periodic reports (weekly/monthly) with actionable insights", delivery: "PDF Reports" },
  { name: "SQL Analytics", description: "Database structure analysis, query-based insights, and reporting", delivery: "CSV Exports + Summary PDF" },
  { name: "Marketing Intelligence", description: "Campaign spend-to-revenue measurement with audience segmentation", delivery: "Channel report + test plan" },
  { name: "AI Agents & Automation", description: "Supervised automations for routine, rules-based admin", delivery: "Supervised agent + audit log" },
  { name: "RAG & Semantic Search", description: "Grounded search and chatbots over your own documents", delivery: "Cited search + chatbot" },
  { name: "Machine Learning & Forecasting", description: "Demand, stock, cash-flow and churn forecasting", delivery: "Forecast pack with confidence bands" },
] as const;

export const DELIVERY_TIMELINES = [
  { factor: "Clean data", estimate: "1-3 days" },
  { factor: "Noisy/unclean data", estimate: "3-7 days" },
  { factor: "Basic dashboard", estimate: "2-3 days" },
  { factor: "Advanced reporting", estimate: "5-7 days" },
  { factor: "Revisions", estimate: "+1-2 days per revision" },
] as const;

export type PolicySection = {
  id: string;
  number: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  groups?: { title: string; bullets: string[] }[];
  table?: { headings: string[]; rows: string[][] };
};

export const POLICY_SECTIONS: PolicySection[] = [
  {
    id: "introduction", number: "01", title: "Introduction",
    paragraphs: [
      "Welcome to Somnagentics. We are an India-based data analytics firm established in 2026, specializing in turning raw business data into actionable intelligence for small businesses, cafes, clinics, and e-commerce stores.",
      "This document outlines our Privacy Policy and Service Terms. By engaging with us, you agree to the practices described here.",
    ],
  },
  {
    id: "services", number: "02", title: "Our services (current scope)",
    paragraphs: ["As of September 2026, we offer the following services."],
    table: { headings: ["Service", "Description", "Delivery format"], rows: CURRENT_SCOPE.map((item) => [item.name, item.description, item.delivery]) },
  },
  {
    id: "collection", number: "03", title: "Data collection & usage",
    groups: [
      { title: "3.1 What we collect", bullets: ["Business transaction data (sales, customers, inventory)", "Operational data (appointments, service logs)", "POS exports (CSV/Excel)", "Client feedback and consultation notes"] },
      { title: "3.2 What we do not collect", bullets: ["Personal identification documents (Aadhaar, PAN, Passport)", "Biometric or health-sensitive data, unless anonymized", "Passwords, API keys, or authentication credentials", "Data unrelated to the agreed scope of work"] },
      { title: "3.3 How we use your data", bullets: ["To analyze and derive business insights", "To generate dashboards and reports", "To measure performance and suggest improvements", "To refine our internal methodologies"] },
    ],
  },
  {
    id: "sharing", number: "04", title: "Data sharing & disclosure",
    paragraphs: ["We do not sell, trade, or rent your business data to third parties.", "Limited data may be shared only in these cases:"],
    bullets: ["With your explicit written consent", "If required by law or court order", "With trusted partners under strict NDA"],
  },
  {
    id: "security", number: "05", title: "Data security",
    paragraphs: ["We implement:"],
    bullets: ["TLS/SSL encryption for data transmission", "Role-based access control (only assigned team members)", "Data minimization practices", "Regular internal audits"],
  },
  {
    id: "retention", number: "06", title: "Data retention & deletion",
    bullets: [
      "Data is retained for the engagement duration plus 90 days.",
      "After that, raw files are permanently deleted.",
      "Dashboards and report links are deactivated.",
      `You may request deletion anytime at ${ORGANIZATION.email}.`,
    ],
  },
  {
    id: "ownership", number: "07", title: "Intellectual property",
    bullets: ["Your data remains your property.", "Deliverables (dashboards, reports) become yours upon full payment.", "Our analysis logic, code, and templates remain our intellectual property."],
  },
  {
    id: "delivery", number: "08", title: "Delivery timeline",
    table: { headings: ["Factor", "Estimated time"], rows: DELIVERY_TIMELINES.map((item) => [item.factor, item.estimate]) },
    paragraphs: [`All timelines are in ${ORGANIZATION.timezone}. We operate ${ORGANIZATION.hours}.`],
  },
  {
    id: "refunds", number: "09", title: "Refund & cancellation policy",
    groups: [
      { title: "Free revision", bullets: ["Within 3 days of delivery."] },
      { title: "Cancellation", bullets: ["Written notice is required; completed work is billed proportionally."] },
      { title: "Non-refundable", bullets: ["Custom dashboards completed as specified", "Reports already delivered", "Data processing completed before cancellation"] },
    ],
  },
  {
    id: "liability", number: "10", title: "Liability disclaimer",
    paragraphs: ["We are not liable for:"],
    bullets: ["Loss of revenue or opportunities arising from report usage", "Errors in client-provided source data", "Third-party system failures during delivery"],
  },
  {
    id: "changes", number: "11", title: "Changes to this policy",
    paragraphs: ["We may update this policy. Changes will be posted on our website and are effective immediately."],
  },
  {
    id: "contact", number: "12", title: "Contact us",
    paragraphs: [`Email: ${ORGANIZATION.email}`, "Website: domain to be confirmed", "Country of operation: India", "Established: 2026"],
  },
];

export const WEBSITE_PRIVACY_NOTE = "Website-specific note: Syndock feature requests, if submitted, are stored for reviewing suggestions and contacting you about the project; submitting one does not subscribe you to a newsletter. the sample dashboard and question demo do not process your business data. Alyxa answers from a local policy knowledge base, with chat messages kept in memory for the current page session. Project presentation links open MediaFire directly and do not ask for your email on this website. Contact and newsletter forms prepare email messages that you send yourself. Opening a project download connects you to MediaFire, whose own privacy practices and download steps apply. Fonts and some photographs are delivered by external providers.";

export function policyAsText() {
  return [
    "Somnagentics - Privacy Policy & Service Terms",
    `Effective date: ${POLICY_DATE}`,
    `Last updated: ${POLICY_DATE}`,
    `Company: ${ORGANIZATION.companyName}`,
    `Website: ${ORGANIZATION.name}`,
    `Email: ${ORGANIZATION.email}`,
    "Country of operation: India | Established: 2026",
    ...POLICY_SECTIONS.flatMap((section) => [
      "", `${section.number}. ${section.title.toUpperCase()}`,
      ...(section.paragraphs ?? []),
      ...(section.bullets ?? []).map((item) => `- ${item}`),
      ...(section.groups ?? []).flatMap((group) => [group.title, ...group.bullets.map((item) => `- ${item}`)]),
      ...(section.table ? [section.table.headings.join(" | "), ...section.table.rows.map((row) => row.join(" | "))] : []),
    ]),
    "", WEBSITE_PRIVACY_NOTE, "", "Copyright 2026 Somnagentics. All rights reserved.",
  ].join("\n");
}