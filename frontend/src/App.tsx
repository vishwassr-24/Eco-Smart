import { useCallback, useEffect, useState } from 'react';
import { Navbar, type NavTab } from './components/Navbar';
import { SignInDialog } from './components/SignInDialog';
import { api } from './lib/api';
import { clearAdminSession, getSavedAdminSession, type AdminSession } from './lib/auth';
import { AdminPage } from './pages/AdminPage';
import { AlertsPage } from './pages/AlertsPage';
import { DashboardPage } from './pages/DashboardPage';
import { MapExplorerPage } from './pages/MapExplorerPage';
import type { DashboardSummary } from './types/api';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('ALL');
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() =>
    getSavedAdminSession()
  );
  const [signInOpen, setSignInOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDashboard();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  function handleSignOut() {
    clearAdminSession();
    setAdminSession(null);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        alertCount={summary?.totals.criticalAlertsCount ?? 0}
        adminSession={adminSession}
        onOpenSignIn={() => setSignInOpen(true)}
        onSignOut={handleSignOut}
      />

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === 'dashboard' && (
          <DashboardPage
            summary={summary}
            loading={loading}
            error={error}
            selectedLocationId={selectedLocationId}
            onSelectLocationId={setSelectedLocationId}
            onRefresh={loadDashboard}
            onNavigateAlerts={() => setActiveTab('alerts')}
          />
        )}

        {activeTab === 'map' && (
          <MapExplorerPage
            locations={summary?.locations || []}
            selectedLocationId={
              selectedLocationId === 'ALL'
                ? summary?.locations[0]?.locationId || ''
                : selectedLocationId
            }
            onSelectLocationId={setSelectedLocationId}
          />
        )}

        {activeTab === 'alerts' && <AlertsPage locations={summary?.locations || []} />}

        {activeTab === 'admin' && (
          <AdminPage
            adminSession={adminSession}
            locations={summary?.locations || []}
            onOpenSignIn={() => setSignInOpen(true)}
            onDataChanged={loadDashboard}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          EcoTrack — Smart City Environment Monitoring System · Built for AWS Winter League 2026 ·
          Simulated nodes are explicitly labeled <code>SIMULATED</code>.
        </div>
      </footer>

      <SignInDialog
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onSignedIn={(session) => setAdminSession(session)}
      />
    </div>
  );
}

export default App;
