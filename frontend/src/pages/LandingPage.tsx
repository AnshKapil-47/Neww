import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bento } from '../components/landing/Bento';
import { HeroArt } from '../components/HeroArt';
import { Faq } from '../components/landing/Faq';
import { Showcase } from '../components/landing/Showcase';
import { MarketingFooter } from '../components/MarketingFooter';
import { MarketingHeader } from '../components/MarketingHeader';
import { PromptBox } from '../components/PromptBox';
import { buttonVariants } from '../components/ui/button';
import { BRAND } from '../lib/brand';
import { cn } from '../lib/cn';
import { useStartProject } from '../lib/start-project';
import { EXAMPLE_PROMPTS } from '../lib/templates';

export function LandingPage() {
  const [prompt, setPrompt] = useState('');
  const { start, busy } = useStartProject();
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const { hash } = useLocation();

  // "/#features" style links, from this page or another one
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    return () => clearTimeout(t);
  }, [hash]);

  const pick = (text: string): void => {
    setPrompt(text);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 350);
  };

  return (
    <div className="min-h-svh bg-paper text-fg-heading">
      <MarketingHeader className="-mb-14" />

      {/* Hero */}
      <section className="px-2 pb-2">
        <div className="relative isolate flex min-h-[max(632px,calc(100svh-8px))] flex-col overflow-hidden rounded-b-xl pt-14">
          <HeroArt view="hero" drift className="top-14" />
          <div className="relative mx-auto flex w-full max-w-[826px] flex-1 flex-col items-center justify-center px-5 pb-[15svh] text-center">
            <h1 className="display animate-slide-up text-[38px] sm:text-[52px]">
              Build something <span className="whitespace-nowrap">{BRAND}</span>
            </h1>
            <p className="mt-4 animate-slide-up text-base text-fg-3 [animation-delay:60ms]">Create apps and websites by chatting with AI.</p>
            <div className="mt-8 w-full max-w-[660px] animate-slide-up [animation-delay:120ms]">
              <PromptBox value={prompt} onChange={setPrompt} onSubmit={() => void start(prompt)} busy={busy} suggestions={EXAMPLE_PROMPTS.map((p) => p.replace('Lovable', BRAND))} inputRef={inputRef} />
            </div>
          </div>
        </div>
      </section>

      {/* One platform */}
      <section className="pb-24 pt-28 text-center">
        <h2 className="display mx-auto max-w-[760px] px-6 text-[34px] leading-[1.18] sm:text-[44px]">
          One platform
          <br />
          Endless possibilities
        </h2>
        <div className="mt-8 flex justify-center gap-2.5">
          <Link to="/templates" className={buttonVariants({ variant: 'outline', size: 'lg' })}>View templates</Link>
          <Link to="/signup" className={buttonVariants({ size: 'lg' })}>Get started</Link>
        </div>
        <div className="mt-16">
          <Showcase onPick={pick} />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto w-full max-w-[1200px] scroll-mt-20 px-6 pb-28">
        <h2 className="display mb-10 px-1 text-[34px] leading-[1.18] sm:text-[44px]">For building and beyond</h2>
        <Bento />
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 px-6 pb-28">
        <h2 className="display mb-10 text-center text-[34px] leading-[1.18] sm:text-[44px]">Questions, answered</h2>
        <Faq />
      </section>

      {/* Closing call to action */}
      <section className="relative isolate flex min-h-[500px] items-center justify-center overflow-hidden bg-[#1b1b1b]">
        <HeroArt view="band" />
        <div className={cn('relative mx-auto flex w-full max-w-[826px] flex-col items-center px-5 py-20 text-center')}>
          <h2 className="display text-[34px] leading-[1.15] !text-white sm:text-[44px]">Ready to bring your idea to life?</h2>
          <div className="mt-9 w-full max-w-[500px]">
            <PromptBox value={prompt} onChange={setPrompt} onSubmit={() => void start(prompt)} busy={busy} placeholder={`Ask ${BRAND} to create a prototype…`} aria-label="Describe your idea" />
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
