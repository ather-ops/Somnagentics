import { handler } from "../../../server/alerti-reports.js";

// Groq generation plus Resend delivery can take longer than the default function limit.
export const config = { maxDuration: 60 };

export default handler;
