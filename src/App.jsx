// src/App.jsx
import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsPage from './pages/TermsPage';
import PublicHomePage from './pages/PublicHomePage';
import PublicJatraPage from './pages/PublicJatraPage';
import AppLayout from './layouts/AppLayout';
import ProtectedRoute from './layouts/ProtectedRoute';
import DashboardHome from './pages/public/DashboardHome';
import MyDuesPage from './pages/public/MyDuesPage';
import ProfilePage from './pages/public/ProfilePage';
import TenantHistoryPage from './pages/public/TenantHistoryPage';
import HelpdeskPage from './pages/public/HelpdeskPage';
import AccountsPage from './pages/admin/AccountsPage';
import PendingDuesPage from './pages/admin/PendingDuesPage';
import MembersManagementPage from './pages/admin/MembersManagementPage';
import SystemSettingsPage from './pages/admin/SystemSettingsPage';
import CashbookPage from './pages/admin/CashbookPage';
import RentAndNocPage from './pages/admin/RentAndNocPage';
import InvestmentsPage from './pages/admin/InvestmentsPage';
import NoticesPage from './pages/admin/NoticesPage';
import ReportsPage from './pages/admin/ReportsPage';
import LettersAndDocsPage from './pages/admin/LettersAndDocsPage';
import JatraPage from './pages/admin/JatraPage';
import EmailTemplateEditor from './components/settings/EmailTemplateEditor';
import PwaInstallBanner from './components/common/PwaInstallBanner';
import DirectoryPage from './pages/public/DirectoryPage';
import PollsPage from './pages/public/PollsPage';
import DataImportHubPage from './pages/admin/DataImportHubPage';


function ComingSoon({ titleKey }) {
  const { isMarathi, t } = useLanguage();
  return (
    <div className="rounded-3xl bg-white border border-slate-200 p-6 text-center max-w-lg mx-auto mt-6 shadow-2xs">
      <div className="text-base font-extrabold text-slate-800">{t(titleKey)}</div>
      <p className="text-xs text-slate-500 mt-1">
        {isMarathi
          ? 'हा विभाग आपण पुढच्या टप्प्यात एक-एक करून डिझाइन करणार आहोत.'
          : 'This module will be designed step-by-step in the upcoming phase.'}
      </p>
    </div>
  );
}

function AppRoutes() {
  const { session, loading, refreshUser } = useAuth();
  const { isMarathi } = useLanguage();

  return (
    <Routes>
      {/* Public routes (accessible without login) */}
      <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/home" element={<PublicHomePage />} />
      <Route path="/jatra-form" element={<PublicJatraPage />} />

      <Route
        path="*"
        element={
          loading ? (
            <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center text-sm font-semibold">
              {isMarathi ? 'घराचे दार लोड होत आहे...' : 'Loading your home...'}
            </div>
          ) : !session ? (
            <LoginPage onLoginSuccess={(data) => refreshUser(data?.session)} />
          ) : (
            <Routes>
              <Route element={<AppLayout />}>
                <Route
                  index
                  element={
                    <ProtectedRoute module="dashboard">
                      <DashboardHome />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="my-dues"
                  element={
                    <ProtectedRoute module="my_dues">
                      <MyDuesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="notices"
                  element={
                    <ProtectedRoute module="notices">
                      <NoticesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="helpdesk"
                  element={
                    <ProtectedRoute module="helpdesk">
                      <HelpdeskPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="polls"
                  element={
                    <ProtectedRoute module="polls">
                      <PollsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="directory"
                  element={
                    <ProtectedRoute module="directory">
                      <DirectoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="profile"
                  element={
                    <ProtectedRoute module="profile">
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="tenant-history"
                  element={
                    <ProtectedRoute module="dashboard">
                      <TenantHistoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/accounts"
                  element={
                    <ProtectedRoute module="accounts">
                      <AccountsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/pending-dues"
                  element={
                    <ProtectedRoute module="pending_dues">
                      <PendingDuesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/cashbook"
                  element={
                    <ProtectedRoute module="cashbook">
                      <CashbookPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/rent"
                  element={
                    <ProtectedRoute module="rent">
                      <RentAndNocPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/letters"
                  element={
                    <ProtectedRoute module="letters">
                      <LettersAndDocsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/jatra"
                  element={
                    <ProtectedRoute module="jatra">
                      <JatraPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/reports"
                  element={
                    <ProtectedRoute module="reports">
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/investments"
                  element={
                    <ProtectedRoute module="investments">
                      <InvestmentsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/archive"
                  element={
                    <ProtectedRoute module="archive">
                      <ComingSoon titleKey="archive" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/members"
                  element={
                    <ProtectedRoute module="members_mgmt">
                      <MembersManagementPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/email-templates"
                  element={
                    <ProtectedRoute module="settings">
                      <EmailTemplateEditor />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="admin/settings"
                  element={
                    <ProtectedRoute module="settings">
                      <SystemSettingsPage />
                    </ProtectedRoute>
                  }
                />
<Route
  path="admin/import"
  element={
    <ProtectedRoute module="settings">
      <DataImportHubPage />
    </ProtectedRoute>
  }
/>


                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          )
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <HashRouter>
          <AppRoutes />
          <PwaInstallBanner />
        </HashRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
