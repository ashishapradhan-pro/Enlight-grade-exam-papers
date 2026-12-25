import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

type AuthMode = 'signin' | 'signup';

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing login.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in the Firebase Console (Authentication → Sign-in method → Email/Password). Use Gmail sign-in or enable it first.';
    default:
      return err instanceof Error ? err.message : 'Unable to sign in right now. Please try again.';
  }
}

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isLoadingGoogle, setIsLoadingGoogle] = useState(false);
  const [isSubmittingEmail, setIsSubmittingEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const busy = isLoadingGoogle || isSubmittingEmail;

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setIsLoadingGoogle(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setIsLoadingGoogle(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setIsSubmittingEmail(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        const cleanName = displayName.trim();
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-blocking; user can resend inside the app
        }
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setIsSubmittingEmail(false);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address above first so we can send a reset link.');
      return;
    }
    setIsSubmittingEmail(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setNotice(`Password reset link sent to ${trimmedEmail}. Check your inbox.`);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setIsSubmittingEmail(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F8F6] px-6 py-12">
      <div className="w-full max-w-[440px]">
        {/* Brand Masthead */}
        <div className="mb-8 text-center">
          <img
            src="/assets/aistudio/ENLIGHT_logo_500_X_500_c36d7e1c.png"
            alt="Enlight logo"
            className="mx-auto h-16 w-16 rounded-full object-contain"
          />
          <h1 className="mt-4 font-display text-[28px] font-semibold tracking-tight text-[#18181B]">
            Enlight grade exam papers
          </h1>
          <p className="mt-2 text-sm text-[#52525B]">
            Sign in to grade exam sheets, review corrections, and save your leaderboards.
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-lg border border-[#E4E2DC] bg-white p-7">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-md border border-[#ECC5C5] bg-[#FDF2F2] px-3.5 py-2.5 text-xs leading-relaxed text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-md border border-[#C4E3CD] bg-[#F0F9F3] px-3.5 py-2.5 text-xs leading-relaxed text-[#166534]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Option 1: Gmail / Google Sign-In */}
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-md border border-[#CFCCC3] bg-white px-4 py-2.5 text-sm font-medium text-[#18181B] transition-colors hover:border-[#1E3A8A] hover:bg-[#F8F8F6] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoadingGoogle ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#1E3A8A]" />
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>Continue with Gmail</span>
          </button>

          {/* Hairline divider */}
          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E4E2DC]" />
            <span className="text-xs text-[#71717A]">or continue with email</span>
            <div className="h-px flex-1 bg-[#E4E2DC]" />
          </div>

          {/* Mode Toggle */}
          <div className="mb-5 grid grid-cols-2 rounded-md bg-[#F2F1EC] p-1 text-sm">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMode('signin');
                setError(null);
                setNotice(null);
              }}
              className={`cursor-pointer rounded py-1.5 text-center font-medium transition-colors ${
                mode === 'signin'
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMode('signup');
                setError(null);
                setNotice(null);
              }}
              className={`cursor-pointer rounded py-1.5 text-center font-medium transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Option 2: Email & Password Form */}
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-[#52525B]"
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  maxLength={120}
                  disabled={busy}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Priya Sharma"
                  className="mt-1.5 w-full rounded-md border border-[#E4E2DC] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none disabled:opacity-60"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[#52525B]"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                maxLength={254}
                disabled={busy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-md border border-[#E4E2DC] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#52525B]"
                >
                  Password
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResetPassword}
                    className="cursor-pointer text-xs font-medium text-[#1E3A8A] hover:underline disabled:opacity-50"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative mt-1.5">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                  className="w-full rounded-md border border-[#E4E2DC] bg-white py-2 pr-10 pl-3 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1E3A8A] focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="cursor-pointer absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#71717A] hover:text-[#18181B]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#1E3A8A] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#172E6E] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmittingEmail && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{mode === 'signup' ? 'Create Account' : 'Sign In with Email'}</span>
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-[#71717A]">
          Your question papers and graded reports stay private to your account.
        </p>
      </div>
    </div>
  );
}
