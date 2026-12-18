import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, Lock, Mail, User, X } from 'lucide-react';
import { CharlieBlue } from './CharlieBlue';
import { EASE_PREMIUM } from '../lib/microInteractions';

export interface EmailAuthPayload {
  displayName?: string;
  email: string;
  password: string;
  mode: 'signup' | 'signin';
}

interface AuthAccountModalProps {
  open: boolean;
  onClose: () => void;
  signingIn?: boolean;
  authError?: string | null;
  defaultMode?: 'signup' | 'signin';
  title?: string;
  subtitle?: string;
  badgeText?: string;
  onGoogleAuth: () => Promise<boolean | void>;
  onFacebookAuth?: () => Promise<boolean | void>;
  onEmailAuth: (payload: EmailAuthPayload) => Promise<boolean | void>;
  onForgotPassword?: (email: string) => Promise<void>;
  onContinueWithoutAccount?: () => void;
  continueWithoutAccountLabel?: string;
}

const GoogleIcon: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.94H1.28v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.28 6.6l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
    />
  </svg>
);

const FacebookIcon: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.95.93-1.95 1.88v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07z" />
  </svg>
);

/**
 * Complete, multi-provider Sign-Up & Sign-In modal used consistently across
 * Onboarding and Settings: Email + Password, Forgot Password, Google, and Facebook.
 */
export const AuthAccountModal: React.FC<AuthAccountModalProps> = ({
  open,
  onClose,
  signingIn = false,
  authError = null,
  defaultMode = 'signup',
  title = 'Create your private account',
  subtitle = 'Sync your timeline, habits, and Charlie Blue across every device.',
  badgeText = 'Prioritize Beta · Founding Cohort (50 Spots)',
  onGoogleAuth,
  onFacebookAuth,
  onEmailAuth,
  onForgotPassword,
  onContinueWithoutAccount,
  continueWithoutAccountLabel,
}) => {
  const [mode, setMode] = useState<'signup' | 'signin'>(defaultMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !signingIn) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, signingIn, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    setLocalError(null);
    setResetSent(false);
    await onEmailAuth({
      displayName: mode === 'signup' ? fullName.trim() || undefined : undefined,
      email: cleanEmail,
      password,
      mode,
    });
  };

  const handleReset = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalError('Enter your email address above first so we can send a reset link.');
      return;
    }
    if (!onForgotPassword) return;
    setLocalError(null);
    try {
      await onForgotPassword(cleanEmail);
      setResetSent(true);
    } catch (err) {
      setLocalError((err as Error)?.message || 'Could not send reset email.');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-[#0D0E1B]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            data-testid="auth-account-modal"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.2, ease: EASE_PREMIUM }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] max-h-[90dvh] overflow-y-auto rounded-[28px] bg-white dark:bg-[#161830] border border-[#E6E2F8] dark:border-[#2B2F55] shadow-[0_24px_64px_rgba(13,14,27,0.38)] p-5 sm:p-6 space-y-4 relative"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign-in dialog"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#F4F3FC] dark:bg-[#222546] text-[#5C5E7A] dark:text-[#A8ACC9] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header */}
            <div className="flex flex-col items-center text-center space-y-1.5 pt-0.5">
              <CharlieBlue size={56} mood="proud" ariaLabel="Charlie Blue sign in" />
              <div className="text-[11px] font-extrabold text-[#5B4BE7] dark:text-[#FBC94A]">
                {badgeText}
              </div>
              <h2
                id="auth-modal-title"
                className="font-['Plus_Jakarta_Sans'] text-lg sm:text-xl font-extrabold tracking-tight text-[#1A1B2E] dark:text-white"
              >
                {title}
              </h2>
              <p className="text-xs text-[#5C5E7A] dark:text-[#A8ACC9] leading-relaxed max-w-[330px]">
                {subtitle}
              </p>
            </div>

            {/* Sign Up / Sign In Segmented Tabs */}
            <div
              role="tablist"
              aria-label="Account mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F3F1FC] dark:bg-[#202344]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                data-testid="auth-tab-signup"
                onClick={() => {
                  setMode('signup');
                  setLocalError(null);
                  setResetSent(false);
                }}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-[#5B4BE7] text-[#1A1B2E] dark:text-white shadow-xs'
                    : 'text-[#616380] dark:text-[#A8ACC9]'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                data-testid="auth-tab-signin"
                onClick={() => {
                  setMode('signin');
                  setLocalError(null);
                  setResetSent(false);
                }}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white dark:bg-[#5B4BE7] text-[#1A1B2E] dark:text-white shadow-xs'
                    : 'text-[#616380] dark:text-[#A8ACC9]'
                }`}
              >
                Sign In
              </button>
            </div>

            {/* Social Providers: Google + Facebook */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void onGoogleAuth()}
                data-testid="auth-modal-google-btn"
                className="min-h-[46px] px-3.5 rounded-2xl bg-white dark:bg-[#202344] hover:bg-[#FAF9FF] dark:hover:bg-[#282C54] border border-[#E2DFF5] dark:border-[#343968] text-[#1A1B2E] dark:text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <GoogleIcon />
                <span>{signingIn ? 'Connecting…' : 'Google'}</span>
              </button>

              {onFacebookAuth && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void onFacebookAuth()}
                  data-testid="auth-modal-facebook-btn"
                  className="min-h-[46px] px-3.5 rounded-2xl bg-[#1877F2] hover:bg-[#1668D6] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  <FacebookIcon />
                  <span>Facebook</span>
                </button>
              )}
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-[#EAE6F8] dark:bg-[#2A2E54]" />
              <span className="text-[11px] font-bold text-[#7C7E99] dark:text-[#9CA0C4]">
                or with email
              </span>
              <div className="h-px flex-1 bg-[#EAE6F8] dark:bg-[#2A2E54]" />
            </div>

            {/* Full Email & Password Form */}
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
              {mode === 'signup' && (
                <div className="relative">
                  <User className="w-4 h-4 text-[#8E90AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    autoComplete="name"
                    aria-label="Full name"
                    data-testid="auth-modal-name-input"
                    className="w-full min-h-[44px] rounded-xl bg-[#FAF9FE] dark:bg-[#121428] border border-[#E2DFF5] dark:border-[#2E3258] focus:border-[#5B4BE7] pl-10 pr-3.5 text-xs font-semibold text-[#1A1B2E] dark:text-white outline-none"
                  />
                </div>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 text-[#8E90AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  autoComplete="email"
                  aria-label="Email address"
                  data-testid="auth-modal-email-input"
                  className="w-full min-h-[44px] rounded-xl bg-[#FAF9FE] dark:bg-[#121428] border border-[#E2DFF5] dark:border-[#2E3258] focus:border-[#5B4BE7] pl-10 pr-3.5 text-xs font-semibold text-[#1A1B2E] dark:text-white outline-none"
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E90AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Create password (6+ characters)' : 'Password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  aria-label="Password"
                  data-testid="auth-modal-password-input"
                  className="w-full min-h-[44px] rounded-xl bg-[#FAF9FE] dark:bg-[#121428] border border-[#E2DFF5] dark:border-[#2E3258] focus:border-[#5B4BE7] pl-10 pr-10 text-xs font-semibold text-[#1A1B2E] dark:text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-[#7E809B] hover:text-[#1A1B2E] dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {mode === 'signin' && onForgotPassword && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleReset()}
                    className="min-h-[36px] px-2 rounded-lg text-[11px] font-bold text-[#5B4BE7] dark:text-[#B5ACFF] hover:underline cursor-pointer inline-flex items-center"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {resetSent && (
                <p className="text-xs font-semibold text-[#1E7A4F] dark:text-[#6EE7B7] text-center">
                  Password reset link sent! Check your inbox.
                </p>
              )}

              {(localError || authError) && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-[#C94B2B] dark:text-[#FCA5A5] text-center bg-[#FEF2F2] dark:bg-[#2A151B] border border-[#FECACA] dark:border-[#5E2231] rounded-xl px-3 py-2"
                >
                  {localError || authError}
                </p>
              )}

              <button
                type="submit"
                disabled={signingIn}
                data-testid="auth-modal-submit-btn"
                className="w-full min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-60 text-white text-sm font-extrabold shadow-[0_10px_22px_rgba(91,75,231,0.24)] transition cursor-pointer"
              >
                {signingIn
                  ? 'Please wait…'
                  : mode === 'signup'
                    ? 'Create Free Account'
                    : 'Sign In'}
              </button>
            </form>

            {onContinueWithoutAccount && (
              <button
                type="button"
                onClick={onContinueWithoutAccount}
                data-testid="save-modal-continue-local-btn"
                className="w-full min-h-[38px] px-4 rounded-xl text-xs font-bold text-[#6E708D] dark:text-[#9CA0C4] hover:text-[#1A1B2E] dark:hover:text-white transition cursor-pointer"
              >
                {continueWithoutAccountLabel || 'Continue without signing in →'}
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
