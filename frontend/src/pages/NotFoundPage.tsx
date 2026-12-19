import { Link } from 'react-router-dom';
import { HeroArt } from '../components/HeroArt';
import { buttonVariants } from '../components/ui/button';
import { Logo } from '../components/ui/logo';

export function NotFoundPage() {
  return (
    <div className="relative grid min-h-svh place-items-center overflow-hidden bg-paper px-6">
      <HeroArt view="hero" className="opacity-60" />
      <div className="relative text-center">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <p className="display bg-gradient-to-r from-brand-orange via-brand-red to-brand-blue bg-clip-text text-[96px] !text-transparent">404</p>
        <h1 className="mt-2 text-xl font-semibold text-fg-heading">This page doesn’t exist</h1>
        <p className="mt-2 text-fg-3">The link may be broken, or the page may have moved.</p>
        <Link to="/" className={`${buttonVariants({ size: 'lg' })} mt-8`}>Back to home</Link>
      </div>
    </div>
  );
}
