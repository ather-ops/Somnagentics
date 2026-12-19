import ReferenceDirection from "./pages/ReferenceDirection";
import { AuthProvider } from "./auth/AuthProvider";
import { AlertiAuthPage, AlertiAuthCallback, AlertiResetPassword, AlertiAuthGate } from "./alerti/AlertiAuth";
import LinearDirection from "./pages/LinearDirection";
import LinearHome from "./pages/LinearHome";
import AthervaPreview from "./pages/AthervaPreview";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import EdgeTouch from "./components/EdgeTouch";
import { AlertiNew, RolevityNew, SyndockNew } from "./pages/ProductLanding";
import FeaturePage from "./alerti/FeaturePage";
import { Workspace, WorkspacePlaceholder } from "./alerti/Workspace";
import StoresPage from "./alerti/StoresPage";
import ProductIntelligencePage from "./alerti/ProductIntelligencePage";
import ReportHistoryPage from "./alerti/ReportHistoryPage";
import RecipientsPage from "./alerti/RecipientsPage";
import AlertsPage from "./alerti/AlertsPage";
import MonitoringSchedulePage from "./alerti/MonitoringSchedulePage";
import SettingsPage from "./alerti/SettingsPage";
import { AtlasWorkspace, OverviewPage as AtlasOverviewPage, MatchesPage as AtlasMatchesPage, AlertsPage as AtlasAlertsPage, ApplicationsPage as AtlasApplicationsPage, SchedulePage as AtlasSchedulePage, ProfilePage as AtlasProfilePage, SettingsPage as AtlasSettingsPage, AgentPage as AtlasAgentPage } from "./atlas/AtlasWorkspace";
import "./atlas/atlas.css";
import { useReferenceMotion, useScrollMotion } from "./components/Motion";
import { useLocation } from "react-router-dom";
import "./alerti/alerti-experience.css";
import "./alerti/stores.css";
import "./alerti/products.css";
import "./alerti/reports.css";
import "./alerti/recipients.css";
import "./alerti/dashboard.css";
import "./alerti/workspace-theme.css";
import ProjectPresentations from "./pages/ProjectPresentations";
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
import "./alerti/landing.css";
import "./alerti/craft-reference.css";
import "./alerti/playful-reference.css";
import "./github-linear.css";
import "./reference-theme.css";
import "./reference-global.css";
import "./pages/linear-site.css";
import "./linear-polish.css";
import "./pages/dark-pages.css";
import "./alerti/workspace-dark.css";
import "./fresh-design.css";
import "./interaction-polish.css";

function MotionRoot() {
  const { pathname } = useLocation();
  useReferenceMotion([pathname]);
  useScrollMotion([pathname]);
  return null;
}

function AnimatedRoutes() {
  const location = useLocation();
  return <div className="route-enter" key={location.pathname}><SiteRoutes /></div>;
}

function LegacyRolevityRedirect() {
  const location = useLocation();
  return <Navigate to={location.pathname.replace(/^\/atlas/, "/rolevity") + location.search + location.hash} replace />;
}

function SiteRoutes() {
  return (
      <Routes>
        <Route path="/alerti/login" element={<AlertiAuthPage initialMode="login" />} />
        <Route path="/alerti/signup" element={<AlertiAuthPage initialMode="signup" />} />
        <Route path="/alerti/auth/callback" element={<AlertiAuthCallback />} />
        <Route path="/alerti/auth/reset-password" element={<AlertiResetPassword />} />
        <Route path="/alerti" element={<AlertiNew />} />
        <Route path="/alerti/features/:slug" element={<FeaturePage />} />
        <Route path="/alerti/app" element={<AlertiAuthGate><Workspace /></AlertiAuthGate>}>
          <Route index element={<WorkspacePlaceholder />} />
          <Route path="stores" element={<StoresPage />} />
          <Route path="products" element={<ProductIntelligencePage />} />
          <Route path="reports" element={<ReportHistoryPage />} />
          <Route path="recipients" element={<RecipientsPage />} />
          <Route path="alerts" element={<AlertsPage />} />
          <Route path="schedule" element={<MonitoringSchedulePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="/atlas/*" element={<LegacyRolevityRedirect />} />
        <Route path="/rolevity" element={<RolevityNew />} />
        <Route path="/rolevity/app" element={<AtlasWorkspace />}>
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
          <Route path="atherva-preview" element={<AthervaPreview />} />
          <Route index element={<LinearHome />} />
          <Route path="reference-direction" element={<ReferenceDirection />} />
          <Route path="linear-direction" element={<LinearDirection />} />
          <Route path="explore" element={<ProjectPresentations />} />
          <Route path="marketify" element={<Navigate to="/syndock" replace />} />
          <Route path="syndock" element={<SyndockNew />} />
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
  return <AuthProvider><BrowserRouter><MotionRoot /><EdgeTouch /><AnimatedRoutes /></BrowserRouter></AuthProvider>;
}
