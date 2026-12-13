import { ORGANIZATION } from "./organization";
import { CURRENT_SCOPE, DELIVERY_TIMELINES, POLICY_DATE, POLICY_SECTIONS } from "./policy";
import { DEMOS } from "./site";

export type AlyxaAnswer = {
  text: string;
  link?: { label: string; to: string };
};

function sectionText(id: string) {
  const section = POLICY_SECTIONS.find((item) => item.id === id);
  if (!section) return "";
  return [
    ...(section.paragraphs ?? []),
    ...(section.bullets ?? []),
    ...(section.groups ?? []).map((group) => `${group.title}: ${group.bullets.join(" ")}`),
  ].join(" ");
}

function policyAnswer(id: string, text?: string): AlyxaAnswer {
  const section = POLICY_SECTIONS.find((item) => item.id === id)!;
  const route = ["ownership", "delivery", "refunds", "liability"].includes(id) ? "/terms" : "/privacy";
  return {
    text: text ?? sectionText(id),
    link: { label: `Policy ${Number(section.number)}: ${section.title}`, to: `${route}?section=${id}` },
  };
}

const RULES: { id: string; match: RegExp; answer: () => AlyxaAnswer }[] = [
  {
    id: "retention",
    match: /retention|retain|delet|erase|deactivat|hosted access|permanent link|forever|remove (my|our|the) (data|files)|how long.{0,35}(keep|store|hold)|keep.{0,20}(data|file|dashboard|report)|90 days|after.{0,20}(engagement|project ends)/,
    answer: () => policyAnswer("retention", `${sectionText("retention")} I cannot delete data or deactivate a link from this chat; email the team to request that action.`),
  },
  {
    id: "refunds",
    match: /refund|cancel|reimburse|money back|revis|rework|edit.{0,20}(report|dashboard)|changes.{0,20}deliver/,
    answer: () => policyAnswer("refunds", `${sectionText("refunds")} Revisions add an estimated 1-2 days per revision. Contact ${ORGANIZATION.email} to request a revision or give written cancellation notice.`),
  },
  {
    id: "ownership",
    match: /intellectual|ownership|who owns|\bown\b.{0,15}(data|deliverable|code|report|dashboard)|source code|templates|full payment|ip rights/,
    answer: () => policyAnswer("ownership", `${sectionText("ownership")} Ownership of deliverables does not mean indefinite hosted access: dashboard and report links are deactivated after the retention period.`),
  },
  {
    id: "sharing",
    match: /\bsell\b|\btrade\b|\brent\b.{0,15}data|third.party|\bnda\b|partner|shar.{0,30}(data|information)|disclos|court|written consent/,
    answer: () => policyAnswer("sharing"),
  },
  {
    id: "collection",
    match: /collect|aadhaar|aadhar|\bpan\b|passport|identification|biometric|health.sensitive|sensitive data|password|api key|login credential|authenticat|what data|use.{0,15}(my|our|the) data|methodolog|train.{0,20}data/,
    answer: () => policyAnswer("collection"),
  },
  {
    id: "security",
    match: /secur|\bsafe\b|encrypt|tls|ssl|role.based|access control|audit|protect.{0,15}data/,
    answer: () => policyAnswer("security", `Our published policy lists TLS/SSL encryption for transmission, role-based access restricted to assigned team members, data minimization and regular internal audits. We do not ask for passwords, API keys or authentication credentials.`),
  },
  {
    id: "delivery",
    match: /delivery|deliver|turnaround|timeline|how (fast|quick)|how long.{0,20}(take|analysis|dashboard|report)|clean data|noisy|unclean|basic dashboard|advanced report/,
    answer: () => policyAnswer("delivery", `Estimated delivery times: ${DELIVERY_TIMELINES.map((item) => `${item.factor.toLowerCase()}: ${item.estimate}`).join("; ")}. All timelines use ${ORGANIZATION.timezone}. We operate ${ORGANIZATION.hours}. These are estimates, not a single guaranteed completion date for every project.`),
  },
  {
    id: "liability",
    match: /liab|guarantee|loss of revenue|lost revenue|opportunit.{0,15}loss|source.{0,15}error|incorrect data|third.party.{0,15}fail/,
    answer: () => policyAnswer("liability"),
  },
  {
    id: "changes",
    match: /change.{0,15}polic|update.{0,15}polic|changes to.{0,15}terms/,
    answer: () => policyAnswer("changes"),
  },
];

export function getAlyxaAnswer(question: string): AlyxaAnswer {
  const q = question.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  if (!q) return { text: "Ask me about our services, project presentations, delivery times or service terms." };

  if (/alerti|alertia|first product|competitor monitor|shopify.*(monitor|track)|telegram.*(alert|notification)/.test(q)) {
    let text = "Alerti Intelligence is Atherva's first product, in development. It aims to monitor changes in publicly accessible Shopify product catalogs, including price changes, new products and stock availability, with scheduled checks, summaries and planned notifications including email and Telegram. It is not yet launched.";
    if (/price|cost|launch|when|available|ready|access/.test(q)) text = "Alerti Intelligence is in development. A launch date, pricing and feature availability have not been announced. Contact the team to ask about the project.";
    else if (/how|feature|what|track|monitor|telegram/.test(q)) text = "Alerti aims to monitor public Shopify product catalogs for price changes, new products and stock changes. Planned workflows include scheduled monitoring, concise change summaries and planned email and Telegram notifications. These are planned capabilities, not a live-service guarantee.";
    return { text, link: { label: "Explore Alerti Intelligence", to: "/alerti" } };
  }

  // Marketify is a project in development, not the existing live services.
  if (/marketify/.test(q)) {
    let text = "Marketify is Atherva Automations' multi-agent AI marketing project, currently in development and intended to be open source. A public repository has not yet been announced. Its vision is to coordinate research, strategy, content, campaigns and analytics in one workflow. These are planned capabilities, not a live product guarantee.";
    if (/agent|workflow|how.*work|orchestrat/.test(q)) text = "Marketify's planned Marketing Manager coordinates research, strategy, content, social media, email, campaign management and analytics agents. A person would review and approve content before execution; workflows and integrations are still in development.";
    else if (/social|instagram|linkedin|facebook|publish|schedul/.test(q)) text = "Marketify aims to schedule and publish approved social content and retrieve available metrics. Instagram, LinkedIn and Facebook are potential targets, but actual support depends on platform API permissions and developer approval. It is still in development.";
    else if (/email|newsletter|spam|lead|crm|sales/.test(q)) text = "Marketify is intended for digital marketing, including planned newsletters to opted-in audiences. It is not intended as a CRM, lead-finding platform, sales pipeline or unrestricted mass-email sender. Publishing requires approval and supported integrations.";
    else if (/tech|stack|python|database|framework|api|llm|rag/.test(q)) text = "The proposed Marketify stack includes Python, FastAPI, PostgreSQL, Smolagents, LLM APIs, pgvector and Tavily, with scheduling and additional infrastructure as needed. These are plans, not a promise that each integration is implemented.";
    else if (/dashboard|feature|capabilit/.test(q)) text = "The envisioned Marketify dashboard includes an overview, AI marketing manager, research and strategy centers, content studio, social and email tools, campaigns, analytics, agent control and brand settings. These capabilities are planned and in development.";
    else if (/available|launch|price|cost|when|access|ready/.test(q)) text = "Marketify is in development; a launch date, pricing and full feature availability have not been announced. You can use the feature request form to help shape what gets built.";
    else if (/what|problem|benefit|different/.test(q)) text = "Marketify aims to reduce repetitive marketing work by coordinating specialized agents across research, strategy, content, campaigns and analysis. Its goal is a modular open-source alternative with shared context and transparent workflows, not a claim that other tools lack these features. It is in development.";
    return { text, link: { label: "Explore Marketify", to: "/marketify" } };
  }

  if (/delivery format|deliverable format|which formats|what format/.test(q)) {
    return policyAnswer("services", `Our delivery formats are: ${CURRENT_SCOPE.map((item) => `${item.name}: ${item.delivery}`).join("; ")}.`);
  }

  // Specific policy intents come before broad words such as "data" or "report".
  const matched = RULES.filter((rule) => rule.match.test(q));
  if (matched.length) {
    const answers = matched.slice(0, 3).map((rule) => rule.answer());
    return { text: answers.map((item) => item.text).join("\n\n"), link: answers[0].link };
  }

  if (/live (demo|app)|try (it|the|a) (demo|app)|streamlit|agentic|churn|live apps?/.test(q)) {
    return {
      text: `The Atherva Automations team has four project presentations hosted on MediaFire: ${DEMOS.map((demo) => demo.title).join("; ")}. They are linked in the project presentations section on the home page.`,
      link: { label: "See the presentations", to: "/" },
    };
  }

  if (/pptx|presentation|mediafire|download|project example|portfolio|cafe sales|hospital.{0,20}sql/.test(q)) {
    const hospital = /hospital|sql/.test(q);
    return {
      text: "We have four PowerPoint presentations: Amazn AI, Atherva Portfolio, Cafe Sales Analysis and Hospital Management Analysis. Open a project to visit its MediaFire file page. No email is required on our website.",
      link: { label: hospital ? "Get Hospital Management Analysis" : "Explore project downloads", to: `/?demo=${hospital ? "hospital-analysis" : "cafe-sales"}` },
    };
  }

  if (/hours|working|open|office|\bist\b|time zone|timezone|monday|saturday|sunday|weekend/.test(q)) {
    return policyAnswer("delivery", `We operate ${ORGANIZATION.hours}. All delivery timelines are in ${ORGANIZATION.timezone}. Contact ${ORGANIZATION.email} to arrange a conversation.`);
  }

  if (/based|country|india|establish|founded|about atherva|company name|where are/.test(q)) {
    return policyAnswer("introduction", `Atherva Automations is an automation and data analytics team based in ${ORGANIZATION.country}, established in ${ORGANIZATION.founded}. We turn business data into actionable intelligence and working automations for small businesses, cafes, clinics and e-commerce stores. Our contact email is ${ORGANIZATION.email}.`);
  }

  if (/agent|rag|forecast|machine.learn|marketing|coming soon|roadmap/.test(q)) {
    return { text: "All eight services are live today: Data Analysis, Dashboard Building, Business Reporting, SQL Analytics, Marketing Intelligence, AI Agents, RAG & Semantic Search, and Machine Learning. You can explore four PowerPoint presentations in the project presentations section.", link: { label: "Explore all services", to: "/services" } };
  }

  if (/scope|services|available|offer|analysis|analy[sz]|dashboard|report|streamlit|\bsql\b|format/.test(q)) {
    return policyAnswer("services", `As of September 2026, Atherva offers: ${CURRENT_SCOPE.map((item) => `${item.name} (${item.delivery})`).join("; ")}. Share the business question you want to answer so the team can agree the scope with you.`);
  }

  if (/policy|policies|privacy|terms|effective|updated|september/.test(q)) {
    return { text: `Our Privacy Policy & Service Terms are effective and last updated on ${POLICY_DATE}. They cover current services, data collection and use, sharing, security, retention, ownership, estimated delivery, revisions, cancellation and liability. Ask about any of those sections, or read the full document below.`, link: { label: "Read Privacy Policy & Service Terms", to: "/privacy" } };
  }

  if (/human|contact|email|book|call|demo|help|support/.test(q)) {
    return { text: `Email ${ORGANIZATION.email}, or prepare a project enquiry using the contact page. We operate ${ORGANIZATION.hours}. I can explain the published policy but cannot send emails, book a confirmed slot, process a refund or perform account actions.`, link: { label: "Prepare a project enquiry", to: "/contact" } };
  }

  if (/cost|pric|quote|budget|pay/.test(q)) {
    return { text: `No prices are published on this website. Contact ${ORGANIZATION.email} to agree your project scope and commercial terms. Delivered dashboards and reports become yours upon full payment; completed work is billed proportionally if you cancel in writing.`, link: { label: "Read payment and cancellation terms", to: "/terms?section=refunds" } };
  }

  if (/start|begin|first step|process/.test(q)) {
    return { text: `Start with your business question and a description of the data available. Prepare an enquiry for ${ORGANIZATION.email}; do not include identity documents, passwords, API keys or unneeded sensitive data. The team will agree the scope and delivery estimate with you.`, link: { label: "Get started", to: "/contact" } };
  }

  if (/\bhello\b|\bhi\b|\bhey\b|alyxa|your name|who are you/.test(q)) {
    return { text: `I'm Alyxa, Atherva's on-site guide. I answer from the company's published services and policies, not a live AI model. I can help with project downloads, delivery, privacy, ownership and revisions.` };
  }

  return { text: `I do not have a reliable answer for that in Atherva's published services and policies. Please contact ${ORGANIZATION.email} for clarification. I will not make up a company commitment or perform actions from this chat.`, link: { label: "Contact the team", to: "/contact" } };
}