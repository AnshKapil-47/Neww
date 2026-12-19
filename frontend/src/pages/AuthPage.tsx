import { ArrowUp, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { HeroArt } from '../components/HeroArt';
import { ThemeToggle } from '../components/ThemeToggle';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { HeartMark } from '../components/ui/logo';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRAND } from '../lib/brand';
import { useTypewriter } from '../lib/typewriter';

function ArtPanel() {
  const typed = useTypewriter(
    ['Ask {b} to build your landing page.', 'Ask {b} to make a habit tracker.', 'Ask {b} to design a dashboard.'].map((s) => s.replace('{b}', BRAND)),
    true,
  );
  return (
    <div className="relative m-2 ml-0 hidden overflow-hidden rounded-[28px] lg:block">
      <HeroArt view="hero" />
      <div className="relative grid h-full place-items-center px-10">
        <div className="flex w-full max-w-[450px] items-center gap-3 rounded-2xl bg-surface/85 py-3.5 pl-4 pr-3.5 text-[15px] text-fg shadow-prompt backdrop-blur">
          <span className="min-h-[24px] flex-1">
            {typed}
            <span className="ml-px inline-block h-[18px] w-px translate-y-[3px] animate-caret bg-accent" aria-hidden />
          </span>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-inverse text-fg-inverse"><ArrowUp size={18} strokeWidth={2.4} /></span>
        </div>
      </div>
    </div>
  );
}

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { session, login, signup } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/dashboard';
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  if (session) return <Navigate to={from} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (isLogin) await login(username.trim(), password);
      else await signup(username.trim(), name.trim(), password);
      nav(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? (err.status === 401 ? 'Wrong email or password.' : err.message) : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-svh bg-paper lg:grid-cols-2">
      <div className="relative flex flex-col px-6 py-8 sm:px-12">
        <div className="flex justify-end"><ThemeToggle /></div>
        <main className="mx-auto flex w-full max-w-[350px] flex-1 flex-col justify-center pb-16">
          <Link to="/" aria-label={`${BRAND} home`} className="mb-10 w-fit transition-opacity hover:opacity-80"><HeartMark size={52} /></Link>
          <h1 className="display mb-8 text-[28px]" style={{ letterSpacing: '-0.035em' }}>{isLogin ? 'Log in' : 'Create your account'}</h1>
          <form onSubmit={(e) => void submit(e)} className="space-y-4">
            {!isLogin && (
              <div>
                <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-fg-heading">Name</label>
                <Input id="name" required maxLength={30} autoComplete="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 rounded-full px-4" />
              </div>
            )}
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-fg-heading">Email</label>
              <Input id="email" type="email" required autoFocus autoComplete="username" placeholder="Email" value={username} onChange={(e) => setUsername(e.target.value)} className="h-11 rounded-full px-4" />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-fg-heading">Password</label>
              <div className="relative">
                <Input id="password" type={showPw ? 'text' : 'password'} required minLength={isLogin ? 1 : 4} maxLength={50} autoComplete={isLogin ? 'current-password' : 'new-password'} placeholder={isLogin ? 'Password' : 'At least 4 characters'} value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 rounded-full pl-4 pr-11" />
                <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-fg-3 transition-colors hover:bg-fg/[0.06] hover:text-fg">
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-xl bg-danger/10 px-3.5 py-2.5 text-sm text-danger-fg">{error}</p>}
            <Button type="submit" size="lg" disabled={busy} className="w-full">
              {busy ? <><Loader2 size={16} className="animate-spin" /> Please wait…</> : 'Continue'}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-fg-3">
            {isLogin ? (
              <>Don’t have an account? <Link className="font-medium text-fg-heading underline underline-offset-2" to="/signup" state={{ from }}>Create your account</Link></>
            ) : (
              <>Already have an account? <Link className="font-medium text-fg-heading underline underline-offset-2" to="/login" state={{ from }}>Log in</Link></>
            )}
          </p>
        </main>
      </div>
      <ArtPanel />
    </div>
  );
}

