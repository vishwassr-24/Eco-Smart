import { Activity, Bell, LayoutDashboard, LogOut, MapPin, Menu, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import type { AdminSession } from '../lib/auth';
import { cn } from './Badge';

export type NavTab = 'dashboard' | 'map' | 'alerts' | 'admin';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  alertCount: number;
  adminSession: AdminSession | null;
  onOpenSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'City Map', icon: MapPin },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'admin', label: 'Admin Panel', icon: ShieldCheck },
];

export function Navbar({
  activeTab,
  onSelectTab,
  alertCount,
  adminSession,
  onOpenSignIn,
  onSignOut,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function handleNav(tab: NavTab) {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <a
            href="#main-content"
            onClick={(e) => {
              e.preventDefault();
              handleNav('dashboard');
            }}
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-emerald-600"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-slate-900">
                EcoTrack
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Smart City Telemetry · AWS
              </span>
            </div>
          </a>
        </div>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => handleNav(item.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                  isCurrent
                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === 'alerts' && alertCount > 0 && (
                  <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {adminSession ? (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                Admin: {adminSession.email}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Sign out of Admin session"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="hidden items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Sign In</span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-nav-panel"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <nav aria-label="Mobile Primary" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => handleNav(item.id)}
                  className={cn(
                    'flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium',
                    isCurrent
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-700 hover:bg-slate-100'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'alerts' && alertCount > 0 && (
                    <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
                      {alertCount}
                    </span>
                  )}
                </button>
              );
            })}
            <div className="mt-2 border-t border-slate-100 pt-2">
              {adminSession ? (
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    setMobileMenuOpen(false);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                >
                  <span>Sign out ({adminSession.email})</span>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onOpenSignIn();
                    setMobileMenuOpen(false);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Admin Sign In</span>
                </button>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
