import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Navigate, Route, Routes } from "react-router-dom";
import { Shell } from "./components/layout/Shell";
import { useSession } from "./hooks/useSession";
import { LoginPage } from "./pages/auth/LoginPage";
import { ResetPage } from "./pages/auth/ResetPage";
import { SignupPage } from "./pages/auth/SignupPage";
import { AdminPage } from "./pages/admin/AdminPage";
import { AnalyticsPage } from "./pages/analytics/AnalyticsPage";
import { BotPage } from "./pages/bots/BotPage";
import { BotsPage } from "./pages/bots/BotsPage";
import { ConversationsPage } from "./pages/conversations/ConversationsPage";
import { OverviewPage } from "./pages/dashboard/OverviewPage";
import { IntegrationsPage } from "./pages/integrations/IntegrationsPage";
import { KnowledgePage } from "./pages/knowledge-base/KnowledgePage";
import { LandingPage } from "./pages/landing/LandingPage";
import { PlaygroundPage } from "./pages/playground/PlaygroundPage";
import { SettingsPage } from "./pages/settings/SettingsPage";

const queryClient = new QueryClient();

function Private({ children }: { children: ReactNode }) {
  const session = useSession();
  if (!session) return <Navigate to="/login" replace />;
  return <Shell>{children}</Shell>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/reset" element={<ResetPage />} />
        <Route path="/app" element={<Private><OverviewPage /></Private>} />
        <Route path="/app/bots" element={<Private><BotsPage /></Private>} />
        <Route path="/app/bots/:botId" element={<Private><BotPage /></Private>} />
        <Route path="/app/knowledge" element={<Private><KnowledgePage /></Private>} />
        <Route path="/app/playground" element={<Private><PlaygroundPage /></Private>} />
        <Route path="/app/integrations" element={<Private><IntegrationsPage /></Private>} />
        <Route path="/app/analytics" element={<Private><AnalyticsPage /></Private>} />
        <Route path="/app/conversations" element={<Private><ConversationsPage /></Private>} />
        <Route path="/app/settings" element={<Private><SettingsPage /></Private>} />
        <Route path="/app/admin" element={<Private><AdminPage /></Private>} />
      </Routes>
    </QueryClientProvider>
  );
}
