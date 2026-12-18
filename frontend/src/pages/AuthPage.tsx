import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Header } from '../components/Header';

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { session, login, signup } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to={from} replace />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(username.trim(), password);
      else await signup(username.trim(), name.trim(), password);
      nav(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? (err.status === 401 ? 'Wrong email or password.' : err.message) : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const isLogin = mode === 'login';
  return (
    <div className="hero-bg min-h-screen">
      <Header transparent />
      <main className="mx-auto mt-10 w-full max-w-sm rounded-2xl border border-zinc-200 bg-white/90 p-6 shadow-glow backdrop-blur">
        <h1 className="mb-1 text-2xl font-semibold tracking-tight">{isLogin ? 'Welcome back' : 'Create your account'}</h1>
        <p className="mb-5 text-sm text-zinc-500">{isLogin ? 'Log in to continue building.' : 'Start building apps by chatting.'}</p>
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          {!isLogin && <input className="input" placeholder="Your name" required value={name} onChange={(e) => setName(e.target.value)} />}
          <input className="input" type="email" placeholder="Email" required autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <input className="input" type="password" placeholder="Password" required minLength={isLogin ? 1 : 8} autoComplete={isLogin ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn btn-dark w-full" disabled={busy}>{busy ? 'Please wait…' : isLogin ? 'Log in' : 'Sign up'}</button>
        </form>
        <p className="mt-4 text-center text-sm text-zinc-500">
          {isLogin ? <>No account? <Link className="font-medium text-zinc-900 underline" to="/signup" state={{ from }}>Sign up</Link></> : <>Have an account? <Link className="font-medium text-zinc-900 underline" to="/login" state={{ from }}>Log in</Link></>}
        </p>
      </main>
    </div>
  );
}
