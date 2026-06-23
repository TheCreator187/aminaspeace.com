import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { BusinessLoanPage } from "./pages/BusinessLoanPage";
import { CompliancePage } from "./pages/CompliancePage";
import { AdminPage } from "./pages/AdminPage";
import { AdminRoute } from "./components/AdminRoute";
import { FinderPage } from "./pages/FinderPage";
import { CrmPage } from "./pages/CrmPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { ApplicationsPage } from "./pages/ApplicationsPage";
import { PreApplicationsPage } from "./pages/PreApplicationsPage";
import { LoanCalculatorPage } from "./pages/LoanCalculatorPage";
import { PsfGeneratorPage } from "./pages/PsfGeneratorPage";
import { PersonalLoanPage } from "./pages/PersonalLoanPage";
import { TrainingPage } from "./pages/TrainingPage";
import { PrequalifyLinkPage } from "./pages/PrequalifyLinkPage";
import { ProfilePage } from "./pages/ProfilePage";
import { MessagesPage } from "./pages/MessagesPage";
import { CalendarPage } from "./pages/CalendarPage";
import { OpenAchPage } from "./pages/OpenAchPage";
import { VoipPage } from "./pages/VoipPage";
import { VoipProvider } from "./components/voip/VoipProvider";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/apply/personal" element={<PersonalLoanPage />} />
      <Route path="/apply/business" element={<BusinessLoanPage />} />
      <Route
        element={
          <ProtectedRoute>
            <VoipProvider>
              <Layout />
            </VoipProvider>
          </ProtectedRoute>
        }
      >
        <Route index element={<HomePage />} />
        <Route path="finder" element={<FinderPage />} />
        <Route path="crm" element={<CrmPage />} />
        <Route path="calculator" element={<LoanCalculatorPage />} />
        <Route path="psf-generator" element={<PsfGeneratorPage />} />
        <Route path="applications" element={<AdminRoute><ApplicationsPage /></AdminRoute>} />
        <Route path="pre-applications" element={<AdminRoute><PreApplicationsPage /></AdminRoute>} />
        <Route path="compliance" element={<CompliancePage />} />
        <Route path="training" element={<TrainingPage />} />
        <Route path="prequalify-link" element={<PrequalifyLinkPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="phone" element={<VoipPage />} />
        <Route path="admin/openach" element={<AdminRoute><OpenAchPage /></AdminRoute>} />
        <Route path="admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
      </Route>
    </Routes>
  );
}
