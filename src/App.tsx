import { BrowserRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import EdgeTouch from "./components/EdgeTouch";
import AlertiLanding from "./alerti/AlertiLanding";
import FeaturePage from "./alerti/FeaturePage";
import { Workspace, WorkspacePlaceholder } from "./alerti/Workspace";
import CrewChat from "./alerti/CrewChat";
import AlertiIsland from "./alerti/AlertiIsland";
import AtlasLanding from "./atlas/AtlasLanding";
import { AtlasWorkspace, OverviewPage as AtlasOverviewPage, MatchesPage as AtlasMatchesPage, AlertsPage as AtlasAlertsPage, ApplicationsPage as AtlasApplicationsPage, SchedulePage as AtlasSchedulePage, ProfilePage as AtlasProfilePage, SettingsPage as AtlasSettingsPage, AgentPage as AtlasAgentPage } from "./atlas/AtlasWorkspace";
import "./atlas/atlas.css";
import { useScrollMotion } from "./components/Motion";
import { useLocation } from "react-router-dom";
import "./alerti/alerti-experience.css";
import Home, { MarketifySection } from "./pages/Home";
import { ProductDetails } from "./pages/Products";
import { ServicesIndex, ServiceDetail } from "./pages/Services";
import { Platform, WorkIndex, WorkDetail } from "./pages/Platform";
import { InsightsIndex, InsightDetail } from "./pages/Insights";
import { About, Engagements, Faq, Security } from "./pages/Company";
import NotFound, { AlyxaPage, ContactPage, Legal, Sitemap } from "./pages/Support";
import "./pages.css";
import "./home.css";
import "./policy.css";
import "./theme.css";
import "./marketify.css";
import "./edge-lighting.css";
import "./handhold-direction.css";
import "./alerti/topic-pages.css";
import "./alerti/crew-chat.css";
import "./alerti/landing.css";

/**
 * The main site already uses <Reveal> in places; this adds the same
 * data-motion vocabulary to everything else, and re-runs on every route
 * change so a new page's blocks are observed too.
 */
function MotionRoot() {
  const { pathname } = useLocation();
  useScrollMotion([pathname]);
  return null;
}

function AnimatedRoutes() {
  const location = useLocation();
  return <div className="route-enter" key={location.pathname}><SiteRoutes /></div>;
}

function SiteRoutes() {
  return (
      <Routes>
        <Route path="/alerti" element={<AlertiLanding />} />
        <Route path="/alerti/features/:slug" element={<FeaturePage />} />
        <Route path="/alerti/app" element={<Workspace />}>
          <Route index element={<WorkspacePlaceholder />} />
          <Route path="crew" element={<CrewChat />} />
          {["stores", "products", "alerts", "schedule", "recipients", "settings"].map(path => <Route key={path} path={path} element={<WorkspacePlaceholder />} />)}
        </Route>
        <Route path="/atlas" element={<AtlasLanding />} />
        <Route path="/atlas/app" element={<AtlasWorkspace />}>
          <Route index element={<AtlasOverviewPage />} />
          <Route path="matches" element={<AtlasMatchesPage />} />
          <Route path="alerts" element={<AtlasAlertsPage />} />
          <Route path="applications" element={<AtlasApplicationsPage />} />
          <Route path="schedule" element={<AtlasSchedulePage />} />
          <Route path="profile" element={<AtlasProfilePage />} />
          <Route path="agent" element={<AtlasAgentPage />} />
          <Route path="settings" element={<AtlasSettingsPage />} />
        </Route>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="marketify" element={<><h1 className="sr-only">Marketify</h1><MarketifySection /><ProductDetails product="marketify" /></>} />
          <Route path="services" element={<ServicesIndex />} />
          <Route path="services/:slug" element={<ServiceDetail />} />
          <Route path="platform" element={<Platform />} />
          <Route path="work" element={<WorkIndex />} />
          <Route path="work/:slug" element={<WorkDetail />} />
          <Route path="insights" element={<InsightsIndex />} />
          <Route path="insights/:slug" element={<InsightDetail />} />
          <Route path="about" element={<About />} />
          <Route path="engagements" element={<Engagements />} />
          <Route path="security" element={<Security />} />
          <Route path="alyxa" element={<AlyxaPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="faq" element={<Faq />} />
          <Route path="privacy" element={<Legal kind="privacy" />} />
          <Route path="terms" element={<Legal kind="terms" />} />
          <Route path="sitemap" element={<Sitemap />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
  );
}

export default function App() {
  return <BrowserRouter><MotionRoot /><EdgeTouch /><AnimatedRoutes /><AlertiIsland /></BrowserRouter>;
}
