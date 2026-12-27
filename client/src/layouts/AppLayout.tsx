import { Menu, Shield, UserCheck, X, LogOut, Radio } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#00E676]/12 text-[#00E676] border border-[#00E676]/30'
        : 'text-[#94A3B8] hover:text-[#F4F6F8] hover:bg-white/5'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#090B0E] text-[#F4F6F8]">
      <header className="sticky top-0 z-40 border-b border-[#1E2530] bg-[#090B0E]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00E676] rounded-lg">
            <Logo />
          </Link>

          <nav className="hidden md:flex items-center gap-2" aria-label="Primary Navigation">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/match/demo" className={navLinkClass}>
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-[#00E676]" />
                Live Match
              </span>
            </NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-[#F59E0B]" />
                  Admin
                </span>
              </NavLink>
            )}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2 rounded-lg border border-[#242C38] bg-[#11151B] px-3 py-1.5 text-sm">
                  <UserCheck className="h-4 w-4 text-[#00E676]" />
                  <span className="font-medium text-[#F4F6F8]">{user.name}</span>
                  {user.role === 'admin' && (
                    <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">
                      Admin
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#242C38] bg-[#11151B] px-3 py-1.5 text-sm font-medium text-[#94A3B8] hover:border-[#EF4444]/40 hover:text-[#EF4444] transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-[#CBD5E1] hover:text-white hover:bg-white/5 transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-lg bg-[#00E676] px-4 py-1.5 text-sm font-semibold text-[#06140C] hover:bg-[#1AF087] transition-colors shadow-[0_0_20px_rgba(0,230,118,0.2)]"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            className="md:hidden rounded-lg border border-[#242C38] p-2 text-[#94A3B8] hover:text-white"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[#1E2530] bg-[#0E1218] px-4 py-4 space-y-3">
            <div className="flex flex-col gap-1.5">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Home
              </NavLink>
              <NavLink to="/match/demo" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Live Match
              </NavLink>
              {user?.role === 'admin' && (
                <NavLink to="/admin" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  Admin Console
                </NavLink>
              )}
            </div>
            <div className="pt-2 border-t border-[#1E2530]">
              {user ? (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#F4F6F8]">
                    {user.name} ({user.role})
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg border border-[#242C38] px-3 py-1.5 text-xs font-medium text-[#EF4444]"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg border border-[#242C38] py-2 text-center text-sm font-medium"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-[#00E676] py-2 text-center text-sm font-semibold text-[#06140C]"
                  >
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#1A2029] bg-[#090B0E] py-6 text-center text-xs text-[#64748B]">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Krikbuzz Live — Real-Time Cricket Match Centre with AI</span>
          <span className="font-mono-num">WebSocket /ws • PostgreSQL Source of Truth</span>
        </div>
      </footer>
    </div>
  );
}
