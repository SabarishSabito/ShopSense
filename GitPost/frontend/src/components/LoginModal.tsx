import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ShopSenseMark } from '../pages/Landing';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  targetLabel?: string;
}

export default function LoginModal({ open, onClose, onSuccess, targetLabel }: LoginModalProps) {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Please enter both username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      setUsername('');
      setPassword('');
      onClose();
      if (onSuccess) {
        onSuccess();
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Log in to unlock ShopSense"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[420px] rounded-3xl border border-white/15 bg-[#0A0A12]/90 p-7 text-left shadow-2xl backdrop-blur-xl"
        style={{ fontFamily: "'Poppins', system-ui, sans-serif" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-white/55 transition hover:bg-white/10 hover:text-white"
          aria-label="Close login modal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2.5">
            <ShopSenseMark size={44} />
            <span className="shopsense-logo-text text-[22px] leading-none">
              ShopSense
            </span>
          </div>
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-1 text-[11px] font-medium text-teal-200">
            <Lock className="h-3 w-3" />
            <span>Sign in required</span>
          </div>
          <h2
            className="mt-3 text-2xl font-light tracking-[-0.02em]"
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              backgroundImage: 'linear-gradient(90deg, #F5A3C7 0%, #FFFFFF 35%, #FFFFFF 70%, #99F6E4 100%)',
              WebkitBackgroundClip: 'text',
              color: 'transparent',
            }}
          >
            Log In to ShopSense
          </h2>
          <p className="mt-1 text-xs text-white/60">
            {targetLabel
              ? `Log in to unlock the ${targetLabel} preview and your workspace.`
              : 'Log in to unlock menus, previews, and your isolated workspace.'}
          </p>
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-white/75">Username</span>
            <input
              type="text"
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Admin"
              className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-sm text-white placeholder:text-white/30 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-white/75">Password</span>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.05] pl-3.5 pr-10 text-sm text-white placeholder:text-white/30 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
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
        </form>

        <p className="mt-4 text-center text-xs text-white/55">
          Need a temporary account?{' '}
          <Link
            to="/auth?mode=signup"
            onClick={onClose}
            className="font-medium text-teal-300 underline-offset-4 hover:underline"
          >
            Sign Up
          </Link>
        </p>
      </div>
    </div>
  );
}
