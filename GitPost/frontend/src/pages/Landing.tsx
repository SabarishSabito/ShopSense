import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  Globe,
  Home,
  IndianRupee,
  Lock,
  LogOut,
  Mouse,
  Target,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LandingShowcase, { type LandingTab } from '../components/LandingShowcase';
import LoginModal from '../components/LoginModal';
import InfiniteCardCarousel from '../components/InfiniteCardCarousel';

const GLOBE_STILL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/f1631235-0a76-464d-8f1d-2c4b48a997d5.jpg';
const GLOBE_VIDEO =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/e71aea27-a808-4ae3-8231-a469d49285d4.mp4';

const LANG_OPTIONS = [
  { code: 'EN', label: 'English' },
  { code: 'TA', label: 'தமிழ்' },
  { code: 'HI', label: 'हिन्दी' },
];

const NAV_TABS: { id: LandingTab; label: string; icon?: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'forecasting', label: 'Forecasting' },
  { id: 'segmentation', label: 'Segmentation' },
  { id: 'actions', label: 'Actions' },
  { id: 'how-it-works', label: 'How it works' },
];

export function ShopSenseMark({ size = 40 }: { size?: number }) {
  return (
    <img
      src="/shopsense-logo.jpg"
      alt="ShopSense logo"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shopsense-logo-img shrink-0 select-none"
    />
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [lang, setLang] = useState('EN');
  const [langOpen, setLangOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeTab, setActiveTab] = useState<LandingTab>('home');
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [pendingTab, setPendingTab] = useState<LandingTab | null>(null);
  const [pendingLabel, setPendingLabel] = useState<string | undefined>(undefined);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || reducedMotion) return;
    const onTimeUpdate = () => {
      if (!v.duration || Number.isNaN(v.duration)) return;
      const remaining = v.duration - v.currentTime;
      if (remaining < 0.8) {
        v.style.opacity = String(Math.max(0.25, remaining / 0.8));
      } else if (v.currentTime < 0.6) {
        v.style.opacity = String(Math.min(1, 0.25 + (v.currentTime / 0.6) * 0.75));
      } else {
        v.style.opacity = '1';
      }
    };
    v.addEventListener('timeupdate', onTimeUpdate);
    return () => v.removeEventListener('timeupdate', onTimeUpdate);
  }, [reducedMotion]);

  const handleLogout = () => {
    logout();
    setActiveTab('home');
    setPendingTab(null);
    setPendingLabel(undefined);
  };

  const selectTab = useCallback(
    (tab: LandingTab, label?: string) => {
      if (tab !== 'home' && !user) {
        setPendingTab(tab);
        setPendingLabel(label);
        setLoginModalOpen(true);
        return;
      }
      setActiveTab(tab);
    },
    [user]
  );

  const activeIndex = useMemo(
    () => Math.max(0, NAV_TABS.findIndex((t) => t.id === activeTab)),
    [activeTab]
  );

  const handleCarouselIndexChange = useCallback((idx: number) => {
    const next = NAV_TABS[idx]?.id;
    if (next) setActiveTab(next);
  }, []);

  const homeHeroContent = (
    <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
      <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
        <Zap className="h-3.5 w-3.5 text-teal-300" />
        <span>Smart Insights. Smarter Decisions.</span>
      </div>

      <h1
        className="mt-6 text-4xl sm:text-5xl lg:text-[66px] font-bold tracking-[-0.005em] leading-[1.1]"
        style={{
          backgroundImage:
            'linear-gradient(90deg, #F5A3C7 0%, #FFFFFF 28%, #FFFFFF 70%, #99F6E4 100%)',
          WebkitBackgroundClip: 'text',
          color: 'transparent',
        }}
      >
        Turn Your Shop&apos;s Sales Data
        <br />
        Into Clear Daily Actions
      </h1>

      <p className="mt-5 max-w-2xl text-sm sm:text-[15px] leading-relaxed text-white/75">
        Sales Dashboards, Demand Forecasting And RFM Customer Segmentation—
        <br className="hidden sm:inline" /> Combined Into Ranked Actions Valued In Rupees. No Data Skills Needed.
      </p>

      {/* 4-Pillar Glass Strip */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-white/90 backdrop-blur-md">
        <button
          type="button"
          onClick={() => selectTab('dashboard', 'Dashboard')}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 hover:bg-white/10 transition"
        >
          <BarChart3 className="h-3.5 w-3.5 text-violet-300" />
          Sales Dashboard
        </button>
        <span className="hidden sm:inline text-white/25">·</span>
        <button
          type="button"
          onClick={() => selectTab('forecasting', 'Forecasting')}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 hover:bg-white/10 transition"
        >
          <TrendingUp className="h-3.5 w-3.5 text-teal-300" />
          Demand Forecasting
        </button>
        <span className="hidden sm:inline text-white/25">·</span>
        <button
          type="button"
          onClick={() => selectTab('segmentation', 'Segmentation')}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 hover:bg-white/10 transition"
        >
          <Users className="h-3.5 w-3.5 text-pink-300" />
          RFM Segmentation
        </button>
        <span className="hidden sm:inline text-white/25">·</span>
        <button
          type="button"
          onClick={() => selectTab('actions', 'Actions')}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 hover:bg-white/10 transition"
        >
          <IndianRupee className="h-3.5 w-3.5 text-emerald-300" />
          Ranked ₹ Actions
        </button>
      </div>

      {/* CTAs */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => {
            if (user) {
              navigate('/dashboard');
            } else {
              setPendingTab(null);
              setPendingLabel('Dashboard');
              setLoginModalOpen(true);
            }
          }}
          className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-[#0B0A14] shadow-lg shadow-teal-500/20 transition hover:bg-white/90"
        >
          <span>Launch Dashboard</span>
          <ArrowRight className="h-4 w-4" />
        </button>
        <Link
          to={user ? '/settings' : '/auth?mode=signup'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-white/80 underline-offset-4 transition hover:text-white hover:underline"
        >
          Upload Sales CSV
        </Link>
      </div>
    </div>
  );

  // Slides for Unlocked Landing Page infinite vertical scroll loop
  const carouselSlides = useMemo(
    () => [
      { id: 'home', label: 'Home', content: homeHeroContent },
      {
        id: 'dashboard',
        label: 'Dashboard',
        content: <LandingShowcase tab="dashboard" ctaHref="/dashboard" />,
      },
      {
        id: 'forecasting',
        label: 'Forecasting',
        content: <LandingShowcase tab="forecasting" ctaHref="/forecasting" />,
      },
      {
        id: 'segmentation',
        label: 'Segmentation',
        content: <LandingShowcase tab="segmentation" ctaHref="/segmentation" />,
      },
      {
        id: 'actions',
        label: 'Actions',
        content: <LandingShowcase tab="actions" ctaHref="/actions" />,
      },
      {
        id: 'how-it-works',
        label: 'How it works',
        content: <LandingShowcase tab="how-it-works" ctaHref="/dashboard" />,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user]
  );

  return (
    <div
      className={`relative h-screen w-full overflow-hidden bg-[#050508] text-white flex flex-col`}
      style={{ fontFamily: "'Poppins', system-ui, sans-serif" }}
    >
      {/* Background Media Plate: Globe Still + Rotating Globe Video + Subtle Animated Teal Shade */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 95% 90% at 50% 62%, black 52%, transparent 100%)',
            maskImage:
              'radial-gradient(ellipse 95% 90% at 50% 62%, black 52%, transparent 100%)',
          }}
        >
          <img
            src={GLOBE_STILL}
            alt=""
            className="h-full w-full object-cover object-bottom opacity-95"
          />
          {!reducedMotion && (
            <video
              ref={videoRef}
              src={GLOBE_VIDEO}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              onCanPlay={() => setVideoReady(true)}
              className={`absolute inset-0 h-full w-full object-cover object-bottom transition-opacity duration-700 ${
                videoReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
        </div>

        {/* Subtle animated teal shade over the globe */}
        <div
          className="landing-teal-shade absolute left-1/2 bottom-[-10%] h-[78vh] w-[110vw] blur-[60px]"
          aria-hidden="true"
        />

        {/* Readability scrim */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#050508]/80 via-[#050508]/28 to-[#050508]/70" />
      </div>

      {/* Navigation Bar */}
      <header className="relative z-30 mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-2.5 shrink-0"
        >
          <ShopSenseMark size={40} />
          <span className="shopsense-logo-text text-[20px] leading-none">
            ShopSense
          </span>
        </button>

        {/* Center Nav — locked when logged out; smoothly drives infinite loop when logged in */}
        <nav
          className="order-3 lg:order-2 flex w-full lg:w-auto items-center justify-center gap-1 overflow-x-auto rounded-full border border-white/10 bg-white/[0.04] px-2 py-1.5 backdrop-blur-md text-xs font-medium text-white/75"
          aria-label="Landing navigation"
        >
          {NAV_TABS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            const isLocked = id !== 'home' && !user;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id, label)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 transition ${
                  isActive
                    ? 'bg-white/16 text-white shadow-sm ring-1 ring-teal-300/30'
                    : isLocked
                    ? 'text-white/45 hover:bg-white/[0.06] hover:text-white/80'
                    : 'text-white/70 hover:bg-white/[0.07] hover:text-white'
                }`}
                aria-current={isActive ? 'page' : undefined}
                title={isLocked ? 'Log in to unlock this section' : undefined}
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                <span>{label}</span>
                {isLocked && <Lock className="h-2.5 w-2.5 opacity-60" />}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="order-2 lg:order-3 flex items-center gap-2.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setLangOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 backdrop-blur-md hover:bg-white/10 transition"
              aria-label="Select language"
            >
              <Globe className="h-3.5 w-3.5 text-white/70" />
              <span>{lang}</span>
              <ChevronDown className="h-3 w-3 text-white/60" />
            </button>
            {langOpen && (
              <div className="absolute right-0 mt-2 w-32 rounded-xl border border-white/15 bg-[#0E0D17]/95 p-1 backdrop-blur-xl shadow-2xl">
                {LANG_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setLang(opt.code);
                      setLangOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      lang === opt.code
                        ? 'bg-white/15 text-white'
                        : 'text-white/70 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[10px] opacity-60">{opt.code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {user ? (
            <>
              <span className="hidden sm:inline-flex items-center rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-1.5 text-xs font-medium text-teal-200">
                {user.username}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-medium text-[#0B0A14] transition hover:bg-white/90"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log Out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/auth?mode=login"
                className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-[#0B0A14] transition hover:bg-white/90"
              >
                Log In
              </Link>
              <Link
                to="/auth?mode=signup"
                className="hidden sm:inline-flex rounded-full border border-white/25 bg-white/[0.04] px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/12"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Edge Floating Feature Chips (Home card only) */}
      {activeTab === 'home' && (
        <div className="pointer-events-auto hidden md:block">
          <button
            type="button"
            onClick={() => selectTab('dashboard', 'Dashboard')}
            className="group fixed left-[6%] top-[44%] z-20"
            aria-label="Preview Sales Dashboard"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-teal-300 backdrop-blur-md shadow-lg transition group-hover:scale-105 group-hover:border-teal-300/50">
              <IndianRupee className="h-4 w-4" />
            </div>
            <div className="pointer-events-none absolute left-14 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0E0D17]/90 px-3 py-1.5 text-[11px] text-white/90 opacity-0 transition group-hover:opacity-100">
              Track live revenue in ₹
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectTab('forecasting', 'Forecasting')}
            className="group fixed right-[7%] top-[40%] z-20"
            aria-label="Preview Demand Forecasting"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-sky-300 backdrop-blur-md shadow-lg transition group-hover:scale-105 group-hover:border-sky-300/50">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div className="pointer-events-none absolute right-14 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0E0D17]/90 px-3 py-1.5 text-[11px] text-white/90 opacity-0 transition group-hover:opacity-100">
              Reorder alerts before stock runs out
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectTab('segmentation', 'Segmentation')}
            className="group fixed left-[10%] bottom-[22%] z-20"
            aria-label="Preview RFM Segmentation"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-pink-300 backdrop-blur-md shadow-lg transition group-hover:scale-105 group-hover:border-pink-300/50">
              <Target className="h-4 w-4" />
            </div>
            <div className="pointer-events-none absolute left-14 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0E0D17]/90 px-3 py-1.5 text-[11px] text-white/90 opacity-0 transition group-hover:opacity-100">
              VIP &amp; At-Risk customer groups
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectTab('actions', 'Actions')}
            className="group fixed right-[11%] bottom-[24%] z-20"
            aria-label="Preview Ranked Actions"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-violet-300 backdrop-blur-md shadow-lg transition group-hover:scale-105 group-hover:border-violet-300/50">
              <Zap className="h-4 w-4" />
            </div>
            <div className="pointer-events-none absolute right-14 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0E0D17]/90 px-3 py-1.5 text-[11px] text-white/90 opacity-0 transition group-hover:opacity-100">
              Slow-moving stock offers &amp; ranked actions
            </div>
          </button>
        </div>
      )}

      {/* Main Content:
          - UNLOCKED (logged in): Seamless 90Hz+ infinite vertical card scroll loop
          - LOCKED (logged out): Static Home hero only (no infinite scroll until login) */}
      {user ? (
        <InfiniteCardCarousel
          slides={carouselSlides}
          activeIndex={activeIndex}
          onActiveIndexChange={handleCarouselIndexChange}
          reducedMotion={reducedMotion}
        />
      ) : (
        <main className="relative z-10 mx-auto flex w-full flex-1 max-w-6xl flex-col items-center justify-center px-5 pb-12 pt-4 text-center">
          {homeHeroContent}
        </main>
      )}

      {/* Bottom Menu / Scroll Hint */}
      <footer className="relative z-30 flex items-center justify-center gap-6 pb-5 pt-2 text-[10px] font-medium tracking-[0.22em] text-white/45 shrink-0">
        <button
          type="button"
          onClick={() => selectTab('forecasting', 'Forecasting')}
          className={`inline-flex items-center gap-1 transition ${
            !user ? 'text-white/35 hover:text-white/75' : 'hover:text-teal-300'
          }`}
        >
          <span>FORECAST</span>
          {!user && <Lock className="h-2.5 w-2.5 opacity-60" />}
        </button>
        <div className="flex flex-col items-center gap-1" title={user ? 'Scroll to loop infinitely through cards' : 'Log in to unlock infinite scroll'}>
          <Mouse className="h-4 w-4 text-white/55" />
        </div>
        <button
          type="button"
          onClick={() => selectTab('segmentation', 'Segmentation')}
          className={`inline-flex items-center gap-1 transition ${
            !user ? 'text-white/35 hover:text-white/75' : 'hover:text-pink-300'
          }`}
        >
          <span>RFM</span>
          {!user && <Lock className="h-2.5 w-2.5 opacity-60" />}
        </button>
      </footer>

      <LoginModal
        open={loginModalOpen}
        onClose={() => {
          setLoginModalOpen(false);
          setPendingTab(null);
          setPendingLabel(undefined);
        }}
        onSuccess={() => {
          if (pendingTab) {
            setActiveTab(pendingTab);
            setPendingTab(null);
            setPendingLabel(undefined);
          }
        }}
        targetLabel={pendingLabel}
      />
    </div>
  );
}
