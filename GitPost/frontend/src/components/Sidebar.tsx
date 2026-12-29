import { NavLink, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  TrendingUp,
  Users,
  Zap,
  Settings,
  X,
  LogOut,
  Database,
  Home,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/forecasting', label: 'Forecasting', icon: TrendingUp },
  { to: '/segmentation', label: 'Customer Segmentation', icon: Users },
  { to: '/actions', label: 'Action Recommendations', icon: Zap },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ open, onClose }: SidebarProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    onClose();
    navigate('/', { replace: true });
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 flex h-screen w-64 flex-col border-r border-white/12 text-white transition-transform duration-200 ease-out lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{
          backgroundColor: 'rgba(10, 10, 10, 0.29)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          fontFamily: "'Poppins', system-ui, sans-serif",
        }}
        aria-label="Primary navigation"
      >
        {/* Top ShopSense Branding — logo image is 2x the text size (36px vs 18px) */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <Link
            to="/"
            onClick={onClose}
            className="flex items-center gap-2.5 min-w-0 group"
            title="Back to Landing Page"
          >
            <img
              src="/shopsense-logo.jpg"
              alt="ShopSense logo"
              width={36}
              height={36}
              className="shopsense-logo-img h-9 w-9 shrink-0 select-none"
            />
            <div className="min-w-0">
              <div className="shopsense-logo-text text-[18px] leading-tight">
                ShopSense
              </div>
              <div className="text-[11px] text-[#c4b5fd] leading-tight">
                Smart Insights. Smarter Decisions.
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 p-1.5 text-white/60 hover:border-teal-300/60 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          <Link
            to="/"
            onClick={onClose}
            className="flex items-center gap-2.5 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:border-teal-300/40 hover:bg-white/10 hover:text-white"
          >
            <Home className="h-4 w-4 shrink-0 text-teal-300" />
            <span className="truncate">Landing Home</span>
          </Link>

          <div className="my-3 border-t border-white/10" />

          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-white text-[#0B0A14] border-white shadow-sm'
                    : 'bg-transparent text-white/75 border-transparent hover:border-white/12 hover:bg-white/[0.06] hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#0B0A14]' : 'text-teal-300'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom Signed-in User Badge & Log Out */}
        <div className="shrink-0 border-t border-white/10 p-3.5 space-y-2.5">
          <div className="rounded-xl border border-teal-400/20 bg-teal-500/10 px-3 py-2">
            <p className="text-[11px] font-medium text-teal-200">
              Isolated Workspace Active
            </p>
            <p className="text-[10px] text-white/55">
              Separate SQLite DB &amp; RAM store
            </p>
          </div>

          {user && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-teal-300/40 bg-teal-500/15 text-xs font-semibold uppercase text-teal-200">
                  {user.username.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-white">
                    {user.username}
                  </p>
                  <p className="flex items-center gap-1 truncate text-[10px] text-white/55">
                    <Database className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">{user.db_name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
                className="rounded-lg border border-white/12 p-1.5 text-white/65 transition hover:border-teal-300/60 hover:text-white shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
