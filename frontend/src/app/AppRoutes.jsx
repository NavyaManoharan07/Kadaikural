import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "../components/layout/AppShell.jsx";
import DashboardPage from "../features/dashboard/DashboardPage.jsx";
import VoicePage from "../features/voice/VoicePage.jsx";
import CustomersPage from "../features/customers/CustomersPage.jsx";
import CustomerDetailPage from "../features/customers/CustomerDetailPage.jsx";
import LedgerPage from "../features/ledger/LedgerPage.jsx";
import SettingsPage from "../features/settings/SettingsPage.jsx";

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="voice-assistant" element={<VoicePage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:customerId" element={<CustomerDetailPage />} />
        <Route path="credit-ledger" element={<LedgerPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
