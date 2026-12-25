import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import AsciiBackground from '../components/AsciiBackground';
import Footer from '../components/Footer';
import { getAuthErrorMessage, useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';

const ASCII_LOGO = `▄▀█ █▀ █▀▀ █ █   █ █ █▀▀ █▀█ █▀ █▀▀
█▀█ ▄█ █▄▄ █ █   ▀▄▀ ██▄ █▀▄ ▄█ ██▄`;

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading, login, signup, loginWithGoogle } = useAuth();
  const { notify } = useNotifications();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const redirectTo =
    (location.state?.from?.pathname || '/dashboard') +
    (location.state?.from?.search || '');
  const isSignup = mode === 'signup';
  const isBusy = submitting || googleSubmitting;

  useEffect(() => {
    if (!loading && user) {
      navigate(redirectTo, { replace: true });
    }
  }, [loading, user, navigate, redirectTo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const cred = isSignup
        ? await signup(trimmedEmail, password)
        : await login(trimmedEmail, password);
      notify(`Signed in as ${cred.user?.email || trimmedEmail}`, 'success');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setError('');
    setGoogleSubmitting(true);
    try {
      const cred = await loginWithGoogle();
      notify(`Signed in as ${cred.user?.email || cred.user?.displayName || 'operator'}`, 'success');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = getAuthErrorMessage(err);
      setError(msg);
      notify(msg, 'error');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const toggleMode = () => {
    setError('');
    setMode((prev) => (prev === 'login' ? 'signup' : 'login'));
  };

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col justify-between items-center overflow-x-hidden bg-black">
      <AsciiBackground />

      {/* Mobile: header top / card middle / footer bottom. Tablet+: single centered glass card */}
      <div className="relative z-10 w-full max-w-md flex-1 px-gutter-md py-gutter-xl sm:my-auto sm:flex-none flex flex-col justify-between sm:justify-center sm:gap-gutter-lg sm:bg-surface-container-low/85 sm:backdrop-blur-md sm:border sm:border-outline-variant sm:p-gutter-xl sm:shadow-[0_0_48px_rgba(255,255,255,0.09)]">
        {/* Brand Header */}
        <header className="w-full flex flex-col items-center text-center gap-gutter-sm pt-gutter-md sm:pt-0 sm:border-b sm:border-outline-variant sm:pb-gutter-lg">
          <pre
            aria-label="ASCII VERSE"
            className="font-mono text-[10px] sm:text-[12px] leading-tight text-white select-none drop-shadow-[0_0_12px_rgba(255,255,255,0.55)] overflow-x-auto max-w-full"
          >
            {ASCII_LOGO}
          </pre>
          <p className="text-[13px] leading-5 text-on-surface-variant">
            {isSignup ? 'Create your terminal account.' : 'Turn pixels into symbols.'}
          </p>
        </header>

        {/* Auth Form Card (boxed on mobile, seamless inside outer card on sm+) */}
        <main className="w-full my-gutter-lg sm:my-0">
          <article className="w-full bg-surface-container-low/85 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none border border-outline-variant sm:border-0 p-gutter-lg sm:p-0 shadow-[0_0_40px_rgba(255,255,255,0.07)] sm:shadow-none flex flex-col gap-gutter-md">
            {error && (
              <div
                role="alert"
                className="border border-error/60 bg-error/10 px-3.5 py-2.5 text-[12px] leading-4 text-error"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-1.5 w-full">
                <span className="text-[12px] leading-4 font-medium text-on-surface-variant uppercase tracking-wider">
                  Email
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  disabled={isBusy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@asciiverse.io"
                  className="w-full min-h-[48px] sm:min-h-[42px] bg-surface-container-lowest text-white placeholder-outline border border-outline-variant px-gutter-md py-gutter-sm text-[13px] focus:border-accent focus:outline-none transition-colors duration-100 disabled:opacity-60"
                />
              </label>

              <label className="flex flex-col gap-1.5 w-full">
                <span className="text-[12px] leading-4 font-medium text-on-surface-variant uppercase tracking-wider">
                  Password
                </span>
                <div className="relative flex items-center w-full">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    disabled={isBusy}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full min-h-[48px] sm:min-h-[42px] bg-surface-container-lowest text-white placeholder-outline border border-outline-variant pl-gutter-md pr-12 py-gutter-sm text-[13px] focus:border-accent focus:outline-none transition-colors duration-100 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 inline-flex items-center justify-center w-10 h-10 sm:w-8 sm:h-8 text-on-surface-variant hover:text-accent focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={isBusy}
                className="mt-gutter-xs w-full min-h-[48px] inline-flex items-center justify-center gap-gutter-sm bg-accent text-black border border-accent px-gutter-lg py-gutter-sm text-[14px] font-semibold tracking-wide transition-colors duration-100 hover:bg-[#e4e4e7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 shadow-[0_0_24px_rgba(255,255,255,0.35)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting
                  ? isSignup
                    ? 'Creating account...'
                    : 'Authenticating...'
                  : isSignup
                    ? 'Sign up'
                    : 'Login'}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-gutter-md">
              <div className="h-px flex-1 bg-outline-variant" />
              <span className="text-[11px] font-medium text-on-surface-variant uppercase tracking-widest">
                or
              </span>
              <div className="h-px flex-1 bg-outline-variant" />
            </div>

            {/* Continue with Google */}
            <button
              type="button"
              disabled={isBusy}
              onClick={handleGoogleClick}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 bg-surface-container-low text-white border border-outline-variant px-gutter-lg py-gutter-sm text-[14px] font-semibold transition-colors duration-100 hover:border-accent hover:bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
              </svg>
              <span>{googleSubmitting ? 'Connecting Google...' : 'Continue with Google'}</span>
            </button>
          </article>
        </main>

        {/* Toggle Login / Sign up */}
        <footer className="w-full flex items-center justify-center gap-1.5 pb-gutter-sm sm:pb-0 text-[12px]">
          <span className="text-on-surface-variant">
            {isSignup ? 'Already have an account?' : 'New terminal user?'}
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={toggleMode}
            className="min-h-[44px] sm:min-h-0 px-gutter-xs font-medium text-accent underline underline-offset-4 hover:text-secondary focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSignup ? 'Login' : 'Sign up'}
          </button>
        </footer>
      </div>
      <Footer />
    </div>
  );
}
