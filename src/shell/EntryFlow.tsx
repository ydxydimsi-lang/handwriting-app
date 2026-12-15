import { useEffect, useState } from 'react';
import { ENTRY_TITLE, SPLASH_ART, SPLASH_HOLD_MS, fitEntryStage } from './entryScreen';
import { LoginScreen } from './LoginScreen';
import type { LocalSession } from './localSession';

export function EntryFlow({
  initial,
  showSplash,
  onSplashDone,
  onEnter,
}: {
  initial: LocalSession;
  showSplash: boolean;
  onSplashDone: () => void;
  onEnter: (session: LocalSession, opts?: { openAdult?: boolean }) => void;
}) {
  const [stage, setStage] = useState(() =>
    typeof window === 'undefined' ? fitEntryStage(1280, 720) : fitEntryStage(window.innerWidth, window.innerHeight),
  );

  useEffect(() => {
    const sync = () => setStage(fitEntryStage(window.innerWidth, window.innerHeight));
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  if (showSplash) return <SplashScreen scale={stage.scale} onDone={onSplashDone} />;
  return <LoginScreen initial={initial} onEnter={onEnter} scale={stage.scale} />;
}

function SplashScreen({ scale, onDone }: { scale: number; onDone: () => void }) {
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(onDone, reduced ? 0 : SPLASH_HOLD_MS);
    return () => window.clearTimeout(id);
  }, [onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onDone();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  return (
    <div className="entry-root" role="main" aria-label={ENTRY_TITLE}>
      <button type="button" className="entry-splash" onClick={onDone} aria-label={ENTRY_TITLE}>
        <div className="entry-stage" style={{ transform: `scale(${scale})` }} aria-hidden="true">
          <img className="entry-art" src={SPLASH_ART} width={1280} height={720} alt="" draggable={false} />
        </div>
      </button>
    </div>
  );
}
