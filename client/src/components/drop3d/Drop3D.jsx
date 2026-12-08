import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/format.js';

// Three.js is only fetched when a drop is actually about to be seen, so it never slows the first paint.
const DropScene = lazy(() => import('./DropScene.jsx'));

function canUseWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Shows the static fallback if the 3D scene throws (for example when the GPU context is lost). */
class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { console.warn('3D drop disabled:', err?.message || err); this.props.onError?.(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/**
 * A glossy 3D blood drop.
 *  - `label` writes a blood group on its face; `mark="pulse"` draws the logo's pulse line instead.
 *  - The scene loads lazily, renders only while on screen, and holds still for people who prefer reduced motion.
 *  - Without WebGL, or with data saver on, `fallback` (a flat SVG) is shown instead.
 * Decorative: hidden from assistive tech, because the page already says everything in text.
 * `className` must position the box (for example `absolute inset-0`): the layers inside fill it.
 */
export function Drop3D({ label, mark, fallback = null, interactive = true, className }) {
  const box = useRef(null);
  const [visible, setVisible] = useState(false);
  const [everVisible, setEverVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const reduced = useReducedMotion();
  const [supported] = useState(() => canUseWebGL() && !navigator.connection?.saveData);

  useEffect(() => {
    const el = box.current;
    if (!el || !supported || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) setEverVisible(true);
    }, { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [supported]);

  return (
    <div ref={box} className={className} aria-hidden>
      {/* Flat drop shown until the 3D one has drawn its first frame, and whenever 3D is unavailable. */}
      <div className={cn('absolute inset-0 grid place-items-center transition-opacity duration-300', supported && ready ? 'opacity-0' : 'opacity-100')}>{fallback}</div>
      {supported && everVisible && (
        <div className={cn('absolute inset-0 transition-opacity duration-300', ready ? 'opacity-100' : 'opacity-0')}>
          <SceneBoundary fallback={null} onError={() => setReady(false)}>
            <Suspense fallback={null}>
              <DropScene
                label={label}
                mark={mark}
                // Off screen the render loop idles; with reduced motion it only redraws when something changes.
                animate={visible && !reduced}
                interactive={interactive}
                onReady={() => setReady(true)}
              />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
    </div>
  );
}
