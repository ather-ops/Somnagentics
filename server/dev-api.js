import http from "node:http";
import { handler as featureRequestsHandler } from "./feature-requests.js";
import { handler as alertiSessionHandler } from "./alerti-session.js";
import { handler as alertiStoresHandler } from "./alerti-stores.js";
import { handler as alertiProductsHandler } from "./alerti-products.js";
import { handler as alertiMonitorHandler } from "./alerti-monitor.js";
import { handler as alertiReportsHandler } from "./alerti-reports.js";
import { handler as alertiReportHistoryHandler } from "./alerti-report-history.js";
import { handler as atlasHandler } from "./atlas-http.js";

const routes = new Map([
  ["/api/feature-requests", featureRequestsHandler],
  ["/api/alerti/session", alertiSessionHandler],
  ["/api/alerti/stores", alertiStoresHandler],
  ["/api/alerti/products", alertiProductsHandler],
  ["/api/internal/alerti/monitor", alertiMonitorHandler],
  ["/api/internal/alerti/reports", alertiReportsHandler],
  ["/api/alerti/reports", alertiReportHistoryHandler],
]);

const server = http.createServer(async (req, res) => {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); };

  const path = req.url?.split("?")[0];
  if (path === "/api/atlas" || path?.startsWith("/api/atlas/")) return atlasHandler(req, res);

  const route = routes.get(path);
  if (!route) return res.status(404).json({ error: "Not found." });

  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16000) return res.status(413).json({ error: "Request too large." });
  }
  try { req.body = body ? JSON.parse(body) : {}; }
  catch { return res.status(400).json({ error: "Invalid JSON." }); }

  await route(req, res);
});

server.listen(3001, "127.0.0.1", () => console.log("Local API listening on port 3001"));
