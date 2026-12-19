import { Link } from 'react-router-dom';
import { BRAND } from '../lib/brand';
import { useAuth } from '../lib/auth';
import { HeartMark } from './ui/logo';
import { ThemeToggle } from './ThemeToggle';

const col = 'flex flex-col gap-2.5 text-[15px]';
const link = 'text-white/70 transition-colors hover:text-white';

export function MarketingFooter() {
  const { session } = useAuth();
  return (
    <footer className="bg-[#141313] text-white">
      <div className="mx-auto grid w-full max-w-[1200px] gap-12 px-6 pb-10 pt-20 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <HeartMark size={40} />
          <p className="mt-4 max-w-[16rem] text-sm leading-relaxed text-white/55">Create apps and websites by chatting with AI.</p>
        </div>
        <div className={col}>
          <h3 className="mb-1 text-[15px] font-semibold">Product</h3>
          <Link className={link} to="/#features">Features</Link>
          <Link className={link} to="/templates">Templates</Link>
          <Link className={link} to="/#faq">FAQ</Link>
        </div>
        <div className={col}>
          <h3 className="mb-1 text-[15px] font-semibold">Account</h3>
          {session ? (
            <>
              <Link className={link} to="/dashboard">Dashboard</Link>
              <Link className={link} to="/projects">Projects</Link>
              <Link className={link} to="/settings">Settings</Link>
            </>
          ) : (
            <>
              <Link className={link} to="/login">Log in</Link>
              <Link className={link} to="/signup">Sign up</Link>
            </>
          )}
        </div>
        <div className={col}>
          <h3 className="mb-1 text-[15px] font-semibold">Appearance</h3>
          <div className="-ml-2 text-white"><ThemeToggle className="text-white/80 hover:bg-white/10 hover:text-white" /></div>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between border-t border-white/10 px-6 py-6 text-sm text-white/45">
        <span>© {new Date().getFullYear()} {BRAND}</span>
        <span>Made with React, Fastify and Gemini</span>
      </div>
    </footer>
  );
}
