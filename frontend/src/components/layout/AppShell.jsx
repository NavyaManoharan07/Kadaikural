import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";

const navItems = [
  { to: "/", label: "Dashboard", tamil: "முகப்பு", icon: "▦", end: true },
  { to: "/voice-assistant", label: "Voice Assistant", tamil: "குரல் உதவி", icon: "◉" },
  { to: "/customers", label: "Customers", tamil: "வாடிக்கையாளர்கள்", icon: "◎" },
  { to: "/credit-ledger", label: "Credit Ledger", tamil: "கடன் பதிவேடு", icon: "▤" },
  { to: "/settings", label: "Settings", tamil: "அமைப்புகள்", icon: "⚙" },
];

function Brand() {
  return (
    <NavLink to="/" className="flex items-center gap-3 rounded-lg px-2 py-1" aria-label="KadaiKural dashboard">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-lg font-bold text-white shadow-card">க</span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-bold tracking-tight text-primary">கடைக்குரல்</span>
        <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">KadaiKural</span>
      </span>
    </NavLink>
  );
}

function Navigation({ onNavigate }) {
  return (
    <nav className="flex flex-1 flex-col gap-1" aria-label="Primary navigation">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
              isActive
                ? "bg-primary text-white shadow-card"
                : "text-slate-600 hover:bg-green-50 hover:text-primary"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center text-base">{item.icon}</span>
              <span className="flex flex-col text-left">
                <span>{item.label}</span>
                <span className={`text-xs font-normal ${isActive ? "text-white/75" : "text-muted"}`}>{item.tamil}</span>
              </span>
              {isActive && <span className="sr-only">Current page</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMenuOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen bg-background text-ink">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-white px-4 py-5 lg:flex">
        <div className="mb-7"><Brand /></div>
        <Navigation />
        <div className="mt-5 rounded-2xl border border-line bg-cream p-3.5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Current workspace</p>
          <p className="mt-2 text-sm font-semibold">Sri Murugan Provisions</p>
          <p className="mt-1 text-xs text-muted">Tamil Nadu</p>
        </div>
      </aside>

      {menuOpen && (
        <button
          className="fixed inset-0 z-40 bg-slate-950/25 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        aria-hidden={!menuOpen}
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(18rem,88vw)] flex-col bg-white px-4 py-5 shadow-lift transition-transform lg:hidden ${
          menuOpen ? "visible translate-x-0" : "invisible -translate-x-full"
        }`}
        aria-label="Mobile navigation"
      >
        <div className="mb-7 flex items-center justify-between">
          <Brand />
          <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-xl" aria-label="Close navigation" onClick={() => setMenuOpen(false)}>×</button>
        </div>
        <Navigation onNavigate={() => setMenuOpen(false)} />
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6 lg:h-20 lg:px-8">
          <div className="flex items-center gap-3">
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg border border-line lg:hidden" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
              <span aria-hidden="true" className="text-xl">☰</span>
            </button>
            <div className="lg:hidden"><Brand /></div>
            <div className="hidden lg:block">
              <p className="text-sm font-semibold">வணக்கம் • Welcome</p>
              <p className="mt-0.5 text-xs text-muted">KadaiKural workspace</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden min-h-9 items-center rounded-full border border-line bg-cream px-3 text-xs font-semibold text-slate-700 sm:inline-flex">தமிழ் / English</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-bold text-white" aria-label="Store owner profile">MP</div>
          </div>
        </header>
        <main className="min-h-[calc(100vh-4rem)] px-4 py-6 sm:px-6 lg:min-h-[calc(100vh-5rem)] lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1200px]"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
