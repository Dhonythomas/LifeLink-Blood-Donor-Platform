import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, HandHeart, Siren } from 'lucide-react';
import { cn } from '../../lib/format.js';
import { Button } from '../ui/Button.jsx';
import { canUse3D, useReducedMotion } from './support.js';

// The 3D scene (Three.js) is fetched only when the visitor is close to this section.
const StoryScene = lazy(() => import('./StoryScene.jsx'));

const HEADER = 64; // height of the sticky site header, in px

const STAGES = [
  { title: 'A family needs A+ blood.', text: 'They describe the request: the blood group, how many units, the hospital and how urgent it is. It takes about a minute.' },
  { title: 'Verified donors nearby hear about it first.', text: 'Only compatible, available donors within their travel radius are alerted. Critical requests reach more people.' },
  { title: 'One donor says yes.', text: 'They choose whether to share a phone number. Until they do, you see only their first name and a distance range.' },
  { title: 'Blood is on the way.', text: 'The donor confirms, the request is marked fulfilled, and the family can go back to the patient.' },
];

const stageFor = (p) => (p < 0.2 ? 0 : p < 0.55 ? 1 : p < 0.8 ? 2 : 3);

/**
 * A tall section with a pinned 3D scene. Scrolling plays the story forward and backward.
 * Desktop only: below the `lg` breakpoint it is hidden, nothing is downloaded, and the
 * written "How it works" section carries the same message. It is also skipped without WebGL
 * or when the visitor prefers reduced motion.
 */
export function ScrollStory() {
  const section = useRef(null);
  const progress = useRef(0);
  const fill = useRef(null);
  const hint = useRef(null);
  const [supported] = useState(canUse3D);
  const reduced = useReducedMotion();
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState(0);
  const [ready, setReady] = useState(false);
  const enabled = supported && !reduced;

  useEffect(() => {
    const el = section.current;
    if (!el || !enabled || typeof IntersectionObserver === 'undefined') return undefined;
    const nearIO = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '900px 0px' });
    const visibleIO = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    nearIO.observe(el);
    visibleIO.observe(el);
    return () => { nearIO.disconnect(); visibleIO.disconnect(); };
  }, [enabled]);

  useEffect(() => {
    const el = section.current;
    if (!el || !enabled) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const span = rect.height - (window.innerHeight - HEADER); // how far the pinned scene travels
      const p = Math.min(1, Math.max(0, (HEADER - rect.top) / span));
      progress.current = p;
      setStage((s) => { const n = stageFor(p); return s === n ? s : n; });
      if (fill.current) fill.current.style.transform = `scaleY(${p})`;
      if (hint.current) hint.current.style.opacity = p < 0.03 ? '1' : '0';
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <section ref={section} aria-labelledby="story-title" className="relative hidden h-[400vh] bg-wine-950 text-white lg:block">
      <h2 id="story-title" className="sr-only">How a request becomes a donation</h2>
      <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-hidden">
        <div className={cn('absolute inset-0 transition-opacity duration-700', ready ? 'opacity-100' : 'opacity-0')} aria-hidden>
          {near && (
            <Suspense fallback={null}>
              <StoryScene progress={progress} animate={visible} onReady={() => setReady(true)} />
            </Suspense>
          )}
        </div>
        {/* keeps the words readable where donors drift behind them */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[58%] bg-gradient-to-r from-wine-950 via-wine-950/80 to-transparent" aria-hidden />

        <div className="relative mx-auto flex h-full max-w-6xl items-center px-5">
          <div className="relative w-full max-w-md pl-9">
            {/* a rail that fills as the story moves on; its four dots are the four steps */}
            <div className="absolute bottom-1 left-0 top-1 w-px bg-white/15" aria-hidden>
              <div ref={fill} className="h-full origin-top bg-brand-500" style={{ transform: 'scaleY(0)' }} />
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cn('absolute -left-[3.5px] size-2 rounded-full transition-colors duration-300', i <= stage ? 'bg-brand-500' : 'bg-wine-700')} style={{ top: `calc(${(i / 3) * 100}% - 4px)` }} />
              ))}
            </div>

            <div className="grid">
              {STAGES.map((s, i) => (
                <div
                  key={s.title}
                  aria-hidden={i !== stage}
                  inert={i !== stage}
                  className={cn(
                    'col-start-1 row-start-1 transition-all duration-500 ease-out',
                    i === stage ? 'translate-y-0 opacity-100' : i < stage ? '-translate-y-4 opacity-0' : 'translate-y-4 opacity-0',
                  )}
                >
                  <h3 className="font-display text-4xl font-semibold leading-[1.1] xl:text-5xl">{s.title}</h3>
                  <p className="mt-5 text-lg leading-relaxed text-white/70">{s.text}</p>
                  {i === STAGES.length - 1 && (
                    <div className="mt-8 flex flex-wrap gap-3">
                      <Button as={Link} to="/register?role=recipient" size="lg" icon={Siren}>Request blood</Button>
                      <Button as={Link} to="/register?role=donor" size="lg" variant="secondary" icon={HandHeart}>Become a donor</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div ref={hint} className="pointer-events-none absolute inset-x-0 bottom-6 flex flex-col items-center gap-1 text-sm text-white/55 transition-opacity duration-300" aria-hidden>
          Keep scrolling
          <ChevronDown className="size-4" />
        </div>
      </div>
    </section>
  );
}
