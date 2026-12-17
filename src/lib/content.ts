export { ORGANIZATION as BRAND } from "./organization";
import { ORGANIZATION } from "./organization";
import { WEBSITE_PRIVACY_NOTE } from "./policy";

export type Article = {
  label: string;
  title: string;
  intro: string;
  paragraphs: string[];
};

export const ABOUT = [
  {
    image: "workspace" as const,
    title: "Your data. One clear picture.",
    description: "Bring scattered spreadsheets and sales reports into a view that makes sense.",
    article: {
      label: "DATA ANALYSIS / AVAILABLE NOW",
      title: "Your data. One clear picture.",
      intro: "You do not need another spreadsheet. You need to know what the numbers are telling you.",
      paragraphs: [
        "We start with the sales reports, spreadsheets and business exports you already have. Together, we identify the questions that matter: where revenue comes from, which products perform, and what deserves a closer look.",
        "The analysis is shaped around your business, not a generic template. Data preparation, a focused dashboard and a plain-English explanation form the starting point of every engagement.",
        "Data Analysis is available now. The dashboard on this page uses illustrative sample data and is not connected to a customer account.",
      ],
    },
  },
  {
    image: "owner" as const,
    title: "Less reporting. More running your business.",
    description: "Get practical answers without hiring a full-time data scientist.",
    article: {
      label: "OUR APPROACH",
      title: "Made for the person running the business.",
      intro: "Clear analysis should make your working day simpler, not add another system to manage.",
      paragraphs: [
        "We translate business questions into a small set of useful measures. You see what changed, why it matters and the next question to ask.",
        "We walk through the findings with you and explain any limitations in the data. A beautiful chart is only useful if you can make a decision with it.",
        "Talk to Alyxa for an overview of our services, or send a project brief to the team for a conversation about your business.",
      ],
    },
  },
  {
    image: "desk" as const,
    title: "A smarter foundation for what comes next.",
    description: "Start with analysis today. Build toward marketing, agents and applied AI.",
    article: {
      label: "LOOKING AHEAD",
      title: "Start with clarity. Build from there.",
      intro: "Good AI starts with a clear question and data you understand.",
      paragraphs: [
        "Our full scope is live: Data Analysis, Dashboard Building, Business Reporting, SQL Analytics, Marketing Intelligence, AI Agents, RAG & Semantic Search, and Machine Learning - available to discuss today.",
        "Start with the free 3-7 day trial: we connect one data source and show you what your data is saying. Every service is delivered with a written scope, a human-reviewed read-out and honest limits.",
        "No guaranteed performance outcomes - we report what your own data supports, measured and stated plainly.",
      ],
    },
  },
];

export const FEATURES = [
  { icon: "chart", title: "Sales Analysis", description: "See what drives revenue and where your opportunities are.", status: "Available now", detail: "Review sales trends, product performance and revenue changes using the records your business already collects." },
  { icon: "users", title: "Customer Insights", description: "Understand the customers who keep coming back.", status: "Available now", detail: "Explore repeat purchases, customer segments and retention patterns. Recommendations depend on the quality and coverage of your source data." },
  { icon: "database", title: "Data Preparation", description: "Turn scattered files into an analysis-ready foundation.", status: "Available now", detail: "Organize exports, check for missing values and remove duplicates before analysis. We agree on the scope and handling of your data before an engagement begins." },
  { icon: "dashboard", title: "Clear Dashboards", description: "The numbers that matter, without the noise.", status: "Available now", detail: "Explore focused, understandable dashboards built around your business questions. The interactive dashboard above is a sample, not a live customer workspace." },
  { icon: "target", title: "Marketing Intelligence", description: "Bring better measurement to your next campaign.", status: "Available now", detail: "Campaign spend connected to revenue outcomes, audience segmentation and a test plan you can actually run - with attribution assumptions always stated." },
  { icon: "bot", title: "AI Agents", description: "A helping hand for repetitive business tasks.", status: "Available now", detail: "Supervised agents for routine workflows with a named human reviewer, full action logs and an off switch that belongs to you." },
  { icon: "search", title: "RAG & Semantic Search", description: "Find the right answers inside your own knowledge.", status: "Available now", detail: "Retrieval-based search and chatbots grounded in your own documents, citing the source passage on every answer." },
  { icon: "network", title: "Machine Learning", description: "Explore patterns and plan with more context.", status: "Available now", detail: "Demand, stock, cash-flow and churn forecasting with confidence bands and model limitations explained." },
] as const;

export const STORIES: Article[] = [
  {
    label: "THE FIELD NOTES / 01",
    title: "The five numbers worth looking at every week.",
    intro: "Start with a useful question, not a wall of charts.",
    paragraphs: [
      "Revenue, gross margin, order value, repeat-purchase rate and the number of active customers can be a useful starting point. Choose measures that reflect the way your business actually works.",
      "Compare like with like. A busy holiday week should not be judged against an ordinary one without context. Track changes over time rather than reacting to a single number.",
      "Finish your review with one decision and one question to investigate. Analysis earns its place when it helps you take a better next step.",
    ],
  },
  {
    label: "DATA FOUNDATIONS / 02",
    title: "Clean data is a business advantage, not an IT task.",
    intro: "A reliable answer begins long before the dashboard.",
    paragraphs: [
      "Different product names, missing dates and duplicate orders can quietly change the story in your reports. A simple naming convention and consistent export process go a long way.",
      "Keep an unchanged copy of your original files, record any cleaning steps, and check totals against your source system. This makes your analysis easier to explain and repeat.",
      "You do not need a perfect database to begin. Identify the limitations, start with a focused question and improve the process over time.",
    ],
  },
  {
    label: "CUSTOMER UNDERSTANDING / 03",
    title: "Your next opportunity might be a returning customer.",
    intro: "Look beyond acquisition to understand what makes customers stay.",
    paragraphs: [
      "Separate new and returning customers in your analysis. Their purchase patterns can reveal very different things about the health of your business.",
      "Review time between purchases, product preferences and changes in order value. Treat the patterns as questions to investigate, not automatic explanations of customer behavior.",
      "Use what you learn to improve the experience you already deliver. A clearer picture of retention can be as useful as a bigger advertising budget.",
    ],
  },
  {
    label: "PRACTICAL AI / 04",
    title: "Before adding AI, find the problem worth solving.",
    intro: "Start small enough to learn and specific enough to measure.",
    paragraphs: [
      "Identify a task that is repeated often, has a clear input and output, and can be reviewed by someone who understands the business.",
      "Keep a human in control, establish a baseline and decide how you will recognize a useful result. Do not confuse a convincing demonstration with a dependable workflow.",
      "Our current focus is Data Analysis. Future services will build on that foundation, rather than promise that one model can solve everything.",
    ],
  },
];

export const PRIVACY: Article = {
  label: "PRIVACY",
  title: "Your information stays in your hands.",
  intro: "Somnagentics's Privacy Policy & Service Terms are effective and last updated on September 8, 2026.",
  paragraphs: [
    `Engagement data is retained for the engagement duration plus 90 days. Raw files are then permanently deleted and dashboards and report links deactivated. Request deletion anytime at ${ORGANIZATION.email}.`,
    "Your data remains yours. Delivered dashboards and reports become yours upon full payment; Somnagentics retains its analysis logic, code and templates.",
    WEBSITE_PRIVACY_NOTE,
  ],
};