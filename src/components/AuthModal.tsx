import React, { useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  AlertCircle,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Send,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  checkUsernameAvailable,
  EMAIL_LINK_STORAGE_KEY,
  isValidRefCodeFormat,
  isValidUsernameFormat,
  lookupReferralCode,
  normalizeRefCode,
  normalizeUsername,
  readPendingReferralCode,
  savePendingReferralCode,
  savePendingUsername,
} from '../services/vpnDataService';
import { ZenoEmblem } from './ZenoEmblem';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  currentUser: User | null;
  affiliateEnabled?: boolean;
  onClose: () => void;
  onAuthSuccess: (user: User, displayNameOverride?: string, usernameOverride?: string) => void;
}

type EmailMethod = 'password' | 'magic_link';

function formatFriendlyAuthError(err: unknown): { message: string; popupBlocked?: boolean } {
  const raw = err instanceof Error ? err.message : 'Authentication failed.';
  if (raw.includes('auth/popup-blocked')) {
    return {
      popupBlocked: true,
      message:
        'Your browser blocked the Google sign-in popup. Click "Use Redirect Sign-In" below to complete Google login.',
    };
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return {
      message: 'Google sign-in window was closed before completing. Click again whenever you are ready.',
    };
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return {
      message: 'Incorrect email or password. Try again, click "Forgot password?", or use Direct Email Link.',
    };
  }
  if (raw.includes('auth/user-not-found')) {
    return {
      message: 'No account was found with that email. Switch to "Register Account" or continue with Google.',
    };
  }
  if (raw.includes('auth/email-already-in-use')) {
    return {
      message: 'This email is already registered. Switch to "Sign In" or continue with Google.',
    };
  }
  if (raw.includes('auth/weak-password')) {
    return {
      message: 'Password is too weak. Use at least 6 characters with letters and numbers.',
    };
  }
  if (raw.includes('auth/too-many-requests')) {
    return {
      message: 'Too many attempts. Please wait a minute before trying again.',
    };
  }
  if (raw.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return {
      message: `Domain "${host}" needs to be added to Firebase Console → Authentication → Settings → Authorized domains before Google/Email sign-in works here.`,
    };
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return {
      message:
        'This email sign-in method is not enabled yet in Firebase Console. Use "Continue with Google" above for instant verified access.',
    };
  }
  return { message: raw.replace('Firebase: ', '') };
}

function getPasswordStrength(pwd: string): { score: number; label: string; color: string } {
  if (!pwd) return { score: 0, label: '', color: 'bg-white/10' };
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (pwd.length >= 10) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/[0-9]/.test(pwd) || /[^A-Za-z0-9]/.test(pwd)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-400' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-400' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-[#7C3AED]' };
  return { score: 4, label: 'Strong', color: 'bg-[#00E5FF]' };
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  currentUser,
  affiliateEnabled = true,
  onClose,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [emailMethod, setEmailMethod] = useState<EmailMethod>('password');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available?: boolean;
    message?: string;
  }>({ checking: false });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [referralStatus, setReferralStatus] = useState<{
    checking: boolean;
    valid?: boolean;
    message?: string;
  }>({ checking: false });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [popupFallbackAvailable, setPopupFallbackAvailable] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    const storedRef = readPendingReferralCode();
    if (storedRef) {
      setReferralCode(storedRef);
    }
    setPopupFallbackAvailable(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  useEffect(() => {
    if (!open || mode !== 'register') return;
    const clean = normalizeUsername(username);
    if (!clean) {
      setUsernameStatus({ checking: false });
      return;
    }
    if (!isValidUsernameFormat(clean)) {
      setUsernameStatus({
        checking: false,
        available: false,
        message: 'Use 3–24 lowercase letters, numbers, or underscores (_).',
      });
      return;
    }

    let cancelled = false;
    setUsernameStatus({ checking: true });
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailable(clean);
      if (cancelled) return;
      setUsernameStatus({
        checking: false,
        available: res.available,
        message: res.available
          ? `@${res.normalized} is available!`
          : res.reason || 'That username is already taken.',
      });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, mode, username]);

  useEffect(() => {
    if (!open || !affiliateEnabled) return;
    const clean = normalizeRefCode(referralCode);
    if (!clean) {
      setReferralStatus({ checking: false });
      return;
    }
    if (!isValidRefCodeFormat(clean)) {
      setReferralStatus({
        checking: false,
        valid: false,
        message: 'Invite codes are 4–20 uppercase letters & numbers.',
      });
      return;
    }

    let cancelled = false;
    setReferralStatus({ checking: true });
    const timer = window.setTimeout(async () => {
      const res = await lookupReferralCode(clean);
      if (cancelled) return;
      setReferralStatus({
        checking: false,
        valid: res.valid,
        message: res.valid
          ? `Valid invite code from ${res.ownerName || 'Partner'}!`
          : 'Invite code not found. Double-check spelling or leave blank.',
      });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, referralCode, affiliateEnabled]);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  if (!open) return null;

  const needsEmailVerification = Boolean(currentUser && !currentUser.emailVerified);

  const handleSuggestUsername = () => {
    const base = normalizeUsername(displayName || email.split('@')[0] || 'zeno_user');
    const prefix = base.length >= 3 ? base.slice(0, 16) : 'zeno_user';
    const suffix = Math.floor(100 + Math.random() * 900);
    setUsername(`${prefix}_${suffix}`.slice(0, 24));
  };

  const persistPendingIdentity = () => {
    const cleanHandle = normalizeUsername(username);
    if (mode === 'register' && cleanHandle && isValidUsernameFormat(cleanHandle)) {
      savePendingUsername(cleanHandle);
    }
    const cleanRef = normalizeRefCode(referralCode);
    if (cleanRef && isValidRefCodeFormat(cleanRef)) {
      savePendingReferralCode(cleanRef);
    }
    return cleanHandle;
  };

  const handleGoogleSignIn = async (useRedirectFallback = false) => {
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanHandle = persistPendingIdentity();
    setIsSubmitting(true);
    try {
      if (useRedirectFallback) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      const cred = await signInWithPopup(auth, googleProvider);
      onAuthSuccess(
        cred.user,
        undefined,
        cleanHandle && isValidUsernameFormat(cleanHandle) ? cleanHandle : undefined
      );
      onClose();
    } catch (err: unknown) {
      const formatted = formatFriendlyAuthError(err);
      if (formatted.popupBlocked) {
        setPopupFallbackAvailable(true);
      }
      setErrorMsg(formatted.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Enter your email address below first, then click "Forgot password?".');
      return;
    }
    setIsSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfoMsg(`Password reset link sent to ${trimmedEmail}. Check your inbox and spam folder.`);
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyAuthError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendDirectEmailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    const cleanHandle = normalizeUsername(username);
    if (mode === 'register' && username.trim().length > 0) {
      if (!isValidUsernameFormat(cleanHandle)) {
        setErrorMsg(
          'Username must be 3–24 characters using lowercase letters, numbers, or underscores (_).'
        );
        return;
      }
      const check = await checkUsernameAvailable(cleanHandle);
      if (!check.available) {
        setErrorMsg(check.reason || 'That @username is already taken. Choose another one.');
        return;
      }
    }

    persistPendingIdentity();
    setIsSubmitting(true);
    try {
      await sendSignInLinkToEmail(auth, trimmedEmail, {
        url: window.location.origin,
        handleCodeInApp: true,
      });
      try {
        localStorage.setItem(EMAIL_LINK_STORAGE_KEY, trimmedEmail);
      } catch {
        // ignore storage errors
      }
      setInfoMsg(
        `Direct login link sent to ${trimmedEmail}! Open your email inbox and click the ZenoPass link to sign in without a password.`
      );
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyAuthError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter the same password.');
      return;
    }

    const cleanHandle = normalizeUsername(username);
    if (mode === 'register' && username.trim().length > 0) {
      if (!isValidUsernameFormat(cleanHandle)) {
        setErrorMsg(
          'Username must be 3–24 characters using lowercase letters, numbers, or underscores (_).'
        );
        return;
      }
      const check = await checkUsernameAvailable(cleanHandle);
      if (!check.available) {
        setErrorMsg(check.reason || 'That @username is already taken. Choose another one.');
        return;
      }
    }

    persistPendingIdentity();
    setIsSubmitting(true);
    try {
      if (mode === 'register') {
        const cleanName = displayName.trim() || cleanHandle || trimmedEmail.split('@')[0];
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: cleanName });
        await sendEmailVerification(cred.user);
        setInfoMsg(
          cleanHandle
            ? `Account created with @${cleanHandle}! Click the verification link sent to ${trimmedEmail}, or continue instantly with Google.`
            : `Account created! Click the verification link sent to ${trimmedEmail}, or continue instantly with Google.`
        );
        onAuthSuccess(cred.user, cleanName, cleanHandle || undefined);
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        if (!cred.user.emailVerified) {
          setInfoMsg(
            'Your email address is awaiting verification. Click the verification link in your inbox, then click "Check Verification".'
          );
        } else {
          onAuthSuccess(cred.user);
          onClose();
        }
      }
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyAuthError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg('Verification email resent. Check your inbox and spam folder.');
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyAuthError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReloadVerification = async () => {
    if (!auth.currentUser) return;
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        onAuthSuccess(auth.currentUser);
        onClose();
      } else {
        setInfoMsg('Email is still pending verification. Please click the link in your inbox.');
      }
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyAuthError(err).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#0E1420] shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-5">
          <div className="flex items-center gap-3">
            <ZenoEmblem size={32} active />
            <div>
              <h2 id="auth-modal-title" className="font-display text-lg font-bold text-white">
                {mode === 'login' ? 'Sign In to ZenoPass' : 'Create ZenoPass Account'}
              </h2>
              <p className="text-xs text-slate-400">
                Google Account, Direct Email Link, or Email &amp; Password
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#090D16] text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {needsEmailVerification && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-amber-200 text-xs leading-relaxed">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                <span>
                  Signed in as <strong>{currentUser?.email}</strong>, awaiting email verification.
                  Click the link in your email to unlock cloud sync, your @username, and rewards.
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleReloadVerification}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Check Verification</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleResendVerification}
                  className="inline-flex min-h-[38px] items-center rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/5"
                >
                  Resend Link
                </button>
              </div>
            </div>
          )}

          {/* Mode Toggle Tabs: Sign In / Register */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#090D16] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login' ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register' ? 'bg-[#7C3AED] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Register Account
            </button>
          </div>

          {/* Google Account Login / Registration */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleGoogleSignIn(false)}
              className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white text-[#0A0E17] px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-60 transition-colors"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>
                {mode === 'register'
                  ? 'Sign Up with Google Account'
                  : 'Continue with Google Account'}
              </span>
            </button>

            {popupFallbackAvailable && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleGoogleSignIn(true)}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20"
              >
                <span>Open Full-Page Google Redirect</span>
              </button>
            )}
          </div>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-white/[0.08]" />
            <span className="mx-3 text-xs text-slate-500">or use direct email</span>
            <div className="flex-grow border-t border-white/[0.08]" />
          </div>

          {/* Direct Email Method Switcher: Password vs Direct Email Magic Link */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setEmailMethod('password');
                setErrorMsg(null);
              }}
              className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                emailMethod === 'password'
                  ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                  : 'border-white/10 bg-[#090D16] text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Email &amp; Password</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEmailMethod('magic_link');
                setErrorMsg(null);
              }}
              className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                emailMethod === 'magic_link'
                  ? 'border-[#00E5FF]/50 bg-[#00E5FF]/10 text-[#00E5FF]'
                  : 'border-white/10 bg-[#090D16] text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Direct Email Link</span>
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-3 text-xs text-cyan-200 leading-relaxed"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#00E5FF]" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form
            onSubmit={
              emailMethod === 'magic_link' ? handleSendDirectEmailLink : handlePasswordSubmit
            }
            className="space-y-3.5"
          >
            {mode === 'register' && (
              <>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auth-username"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Choose Your Username
                    </label>
                    <button
                      type="button"
                      onClick={handleSuggestUsername}
                      className="text-[11px] font-medium text-[#00E5FF] hover:underline"
                    >
                      Suggest one
                    </button>
                  </div>
                  <div className="relative">
                    <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#00E5FF]" />
                    <input
                      id="auth-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="alex_secure"
                      maxLength={24}
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] pl-10 pr-4 text-sm font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                    />
                  </div>
                  <div className="mt-1 text-[11px]">
                    {usernameStatus.checking ? (
                      <span className="text-slate-400">Checking username availability...</span>
                    ) : usernameStatus.message ? (
                      <span
                        className={
                          usernameStatus.available ? 'text-[#00E5FF]' : 'text-rose-300'
                        }
                      >
                        {usernameStatus.message}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        Your unique @handle (saved automatically for Google or Email signup).
                      </span>
                    )}
                  </div>
                </div>

                {emailMethod === 'password' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex Mercer"
                        maxLength={80}
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  maxLength={120}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                />
              </div>
            </div>

            {emailMethod === 'magic_link' ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#090D16] p-3 text-xs text-slate-300 leading-relaxed">
                No password required. We&apos;ll send a verified one-click sign-in link directly to
                your email inbox.
              </div>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleForgotPassword}
                        className="text-[11px] font-medium text-[#00E5FF] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {mode === 'register' && password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1 rounded-full ${
                              strength.score >= step ? strength.color : 'bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Password strength: <span className="text-white">{strength.label}</span>
                      </div>
                    </div>
                  )}
                </div>

                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                      />
                    </div>
                    {confirmPassword.length > 0 && (
                      <div
                        className={`mt-1 text-[11px] ${
                          confirmPassword === password ? 'text-[#00E5FF]' : 'text-rose-300'
                        }`}
                      >
                        {confirmPassword === password
                          ? 'Passwords match'
                          : 'Passwords do not match'}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {mode === 'register' && affiliateEnabled && (
              <div>
                <label
                  htmlFor="auth-referral-code"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Referral / Invite Code (Optional)
                </label>
                <div className="relative">
                  <Gift className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A78BFA]" />
                  <input
                    id="auth-referral-code"
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(normalizeRefCode(e.target.value))}
                    placeholder="e.g. ALEX2026"
                    maxLength={20}
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] pl-10 pr-4 text-sm font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                  />
                </div>
                {referralStatus.checking ? (
                  <div className="mt-1 text-[11px] text-slate-400">Checking invite code...</div>
                ) : referralStatus.message ? (
                  <div
                    className={`mt-1 text-[11px] ${
                      referralStatus.valid ? 'text-[#00E5FF]' : 'text-amber-300'
                    }`}
                  >
                    {referralStatus.message}
                  </div>
                ) : null}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-[#0A0E17] hover:brightness-110 disabled:opacity-60 transition-all"
            >
              {emailMethod === 'magic_link' && <Send className="h-4 w-4" />}
              <span>
                {isSubmitting
                  ? 'Please wait...'
                  : emailMethod === 'magic_link'
                    ? mode === 'register'
                      ? 'Send Direct Signup Link to Email'
                      : 'Send Direct Login Link to Email'
                    : mode === 'login'
                      ? 'Sign In with Email'
                      : 'Create ZenoPass Account'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
