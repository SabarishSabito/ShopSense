import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ShopSenseMark } from './Landing';

export default function Auth() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { login, signup, tempUsersCount, tempUsersLimit } = useAuth();

  const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);

  // Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Signup 2-step state
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [showDemoGoogleModal, setShowDemoGoogleModal] = useState(false);
  const [googleLinked, setGoogleLinked] = useState<{ email: string; name: string } | null>(null);
  const [signupUsername, setSignupUsername] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next);
    setError(null);
    setSearchParams({ mode: next });
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!loginUsername.trim() || !loginPassword) {
      setError('Please enter both username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(loginUsername.trim(), loginPassword);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoGoogleLink = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.googleVerify({
        email: googleEmail.trim() || 'demo.owner@gmail.com',
        name: googleName.trim() || undefined,
      });
      setGoogleLinked({ email: res.email, name: res.name });
      setShowDemoGoogleModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link Google account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (signupUsername.trim().length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await signup({
        google_email: googleLinked?.email,
        google_name: googleLinked?.name,
        username: signupUsername.trim(),
        password: signupPassword,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#050508] text-white flex flex-col items-center justify-center px-4 py-10"
      style={{ fontFamily: "'Poppins', system-ui, sans-serif" }}
    >
      {/* Ambient Radial Glow Pools matching the Landing Globe */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -left-24 top-1/4 h-[420px] w-[420px] rounded-full opacity-30 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #E11D48 0%, transparent 70%)' }}
        />
        <div
          className="absolute -right-24 top-1/3 h-[440px] w-[440px] rounded-full opacity-35 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #4F46E5 0%, transparent 70%)' }}
        />
        <div
          className="absolute left-1/2 -bottom-32 h-[380px] w-[580px] -translate-x-1/2 rounded-full opacity-25 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #C026D3 0%, transparent 70%)' }}
        />
      </div>

      {/* Header Logo — logo image is 2x the text size (48px vs 24px) */}
      <Link
        to="/"
        className="relative z-10 mb-7 inline-flex items-center gap-3 transition hover:opacity-90"
      >
        <ShopSenseMark size={48} />
        <span className="shopsense-logo-text text-[24px] leading-none">
          ShopSense
        </span>
      </Link>

      {/* Frosted Dark Glass Card */}
      <div className="relative z-10 w-full max-w-[440px] rounded-3xl border border-white/12 bg-white/[0.04] p-7 sm:p-8 backdrop-blur-xl shadow-2xl">
        {/* Heading */}
        <div className="text-center">
          <h1
            className="text-3xl font-light tracking-[-0.02em]"
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              backgroundImage: 'linear-gradient(90deg, #F5A3C7 0%, #FFFFFF 35%, #FFFFFF 65%, #C4B5FD 100%)',
              WebkitBackgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {mode === 'login' ? 'Welcome Back' : 'Create Account'}
          </h1>
          <p className="mt-1.5 text-xs text-white/60">
            {mode === 'login'
              ? 'Sign in to access your isolated ShopSense workspace.'
              : `Add a temporary login (${tempUsersCount}/${tempUsersLimit} slots used) with its own database.`}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="mt-6 grid grid-cols-2 rounded-full border border-white/10 bg-white/[0.03] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`rounded-full py-2 transition ${
              mode === 'login' ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`rounded-full py-2 transition ${
              mode === 'signup' ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        {error && (
          <div
            className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <span>{error}</span>
          </div>
        )}

        {/* LOGIN VIEW */}
        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-white/75">Username</span>
              <input
                type="text"
                autoComplete="username"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Admin"
                className="h-11 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-sm text-white placeholder:text-white/30 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-white/75">Password</span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/[0.05] pl-3.5 pr-10 text-sm text-white placeholder:text-white/30 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-medium text-[#0B0A14] transition hover:bg-white/90 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>Log In</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-white/45">
              <ShieldCheck className="h-3.5 w-3.5 text-violet-300" />
              <span>Each account has its own isolated database &amp; memory.</span>
            </div>
          </form>
        ) : (
          /* SIGN UP VIEW — 2 CRISP STEPS */
          <div className="mt-6 space-y-5">
            {/* Step 1: Link Google Account */}
            {!googleLinked ? (
              <div className="space-y-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-violet-300/90">
                  Step 1 · Link Google Account
                </p>
                {!showDemoGoogleModal ? (
                  <button
                    type="button"
                    onClick={() => setShowDemoGoogleModal(true)}
                    className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-white/25 bg-white/[0.04] text-sm font-medium text-white transition hover:bg-white/10"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.1-1.6H12z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                ) : (
                  <form
                    onSubmit={handleDemoGoogleLink}
                    className="space-y-3 rounded-2xl border border-white/12 bg-white/[0.03] p-4"
                  >
                    <p className="text-[11px] text-amber-200/90">
                      Demo Google Account Link (local mode)
                    </p>
                    <input
                      type="email"
                      required
                      value={googleEmail}
                      onChange={(e) => setGoogleEmail(e.target.value)}
                      placeholder="owner@gmail.com"
                      className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs text-white placeholder:text-white/35 focus:border-violet-400 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={googleName}
                      onChange={(e) => setGoogleName(e.target.value)}
                      placeholder="Display name (optional)"
                      className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs text-white placeholder:text-white/35 focus:border-violet-400 focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 rounded-full bg-white py-2 text-xs font-medium text-[#0B0A14] hover:bg-white/90 disabled:opacity-60"
                      >
                        {submitting ? 'Linking…' : 'Link Account'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDemoGoogleModal(false)}
                        className="rounded-full border border-white/20 px-4 py-2 text-xs text-white/75 hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              /* Step 2: Create Credentials */
              <form onSubmit={handleSignupSubmit} className="space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span className="truncate">{googleLinked.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGoogleLinked(null)}
                    className="text-[10px] underline text-white/60 hover:text-white shrink-0"
                  >
                    Change
                  </button>
                </div>

                <p className="text-[11px] font-medium uppercase tracking-wider text-violet-300/90">
                  Step 2 · Create Credentials
                </p>

                <label className="block space-y-1">
                  <span className="text-xs text-white/75">Username</span>
                  <input
                    type="text"
                    required
                    value={signupUsername}
                    onChange={(e) => setSignupUsername(e.target.value)}
                    placeholder="Choose a username (min 3 chars)"
                    className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-sm text-white placeholder:text-white/30 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-white/75">Password</span>
                  <div className="relative">
                    <input
                      type={showSignupPass ? 'text' : 'password'}
                      required
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.05] pl-3.5 pr-10 text-sm text-white placeholder:text-white/30 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPass((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                      aria-label={showSignupPass ? 'Hide password' : 'Show password'}
                    >
                      {showSignupPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-white/75">Confirm Password</span>
                  <input
                    type={showSignupPass ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-sm text-white placeholder:text-white/30 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-medium text-[#0B0A14] transition hover:bg-white/90 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Create Account</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <Link
        to="/"
        className="relative z-10 mt-6 text-xs text-white/50 hover:text-white/85 transition"
      >
        ← Back to ShopSense Home
      </Link>
    </div>
  );
}
