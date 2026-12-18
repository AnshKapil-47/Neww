import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Logo } from './Logo';

export function Header({ transparent = false }: { transparent?: boolean }) {
  const { session, logout } = useAuth();
  const nav = useNavigate();
  return (
    <header className={`flex items-center justify-between px-6 py-4 ${transparent ? '' : 'border-b border-zinc-200 bg-white'}`}>
      <Logo />
      {session ? (
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-zinc-600 sm:inline">{session.name ?? session.username}</span>
          <button className="btn btn-outline" onClick={() => { logout(); nav('/login'); }}>Log out</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button className="btn btn-ghost" onClick={() => nav('/login')}>Log in</button>
          <button className="btn btn-dark" onClick={() => nav('/signup')}>Get started</button>
        </div>
      )}
    </header>
  );
}
