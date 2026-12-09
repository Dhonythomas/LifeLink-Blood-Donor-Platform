import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { DropMaterial, HEIGHT, LabelDecal, SHIFT, Studio, clamp01, getDropGeometry, lerp } from './shared.jsx';

const INTRO_DELAY = 0.35; // seconds before the drop starts to fall
const FALL = 0.8; // seconds in the air

/**
 * One drop. Three modes of motion:
 *  - idle (default): floats and turns a little towards the pointer;
 *  - intro: first falls in from above, lands with a squash and a ripple, then idles;
 *  - still (`animate` false): sits at rest, for people who prefer reduced motion or while off screen.
 */
function Drop({ label, mark, animate, interactive, intro, onImpact }) {
  const group = useRef();
  const ripples = useRef([]);
  const kick = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const prevLabel = useRef(label);
  const t0 = useRef(null);
  const impacted = useRef(false);
  const { viewport, invalidate, gl } = useThree();
  const geometry = getDropGeometry('high');

  // Turn slightly towards the pointer, measured from the drop's own position so it feels like it is looking at the cursor.
  // Tracked on the window because the canvas itself ignores the pointer.
  useEffect(() => {
    if (!animate || !interactive) return undefined;
    const el = gl.domElement;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const move = (e) => {
      const r = el.getBoundingClientRect();
      pointer.current.x = clamp((e.clientX - (r.left + r.width / 2)) / (window.innerWidth * 0.5));
      pointer.current.y = clamp((e.clientY - (r.top + r.height / 2)) / (window.innerHeight * 0.5));
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [animate, interactive, gl]);

  // A short squash when the label changes, so a new blood group feels acknowledged.
  useEffect(() => {
    if (prevLabel.current !== label) {
      prevLabel.current = label;
      kick.current = 1;
      invalidate();
    }
  }, [label, invalidate]);

  // In the intro layout the drop fills the lower part of a tall box, so it has room to fall into.
  const fit = intro
    ? Math.min((viewport.height * 0.48) / HEIGHT, (viewport.width * 0.9) / 2)
    : Math.min((viewport.height * 0.92) / HEIGHT, (viewport.width * 0.92) / 2);
  const half = (HEIGHT * fit) / 2;
  const restBottom = -viewport.height / 2 + viewport.height * 0.03; // world y of the drop's lowest point at rest

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const k = 1 - Math.pow(0.001, dt); // frame-rate independent smoothing

    // --- turning ---
    const tx = animate ? pointer.current.y * 0.18 + Math.sin(t * 0.5) * 0.04 : 0;
    const ty = animate ? pointer.current.x * 0.38 + Math.sin(t * 0.35) * 0.14 : -0.12;
    g.rotation.x += (tx - g.rotation.x) * k;
    g.rotation.y += (ty - g.rotation.y) * k;

    // --- label squash ---
    kick.current *= Math.pow(0.02, dt);
    const labelSquash = Math.sin(t * 22) * kick.current * 0.07;

    if (!intro) {
      g.position.y = animate ? Math.sin(t * 0.9) * 0.05 * fit : 0;
      g.scale.set(fit * (1 + labelSquash), fit * (1 - labelSquash), fit * (1 + labelSquash));
    } else {
      let bottom = restBottom;
      let sy = 1;
      let settled = 1; // 0 while in the air, ramps to 1 once the bounce is over
      if (animate) {
        if (t0.current === null) t0.current = t;
        const ti = t - t0.current - INTRO_DELAY;
        if (ti < FALL) {
          const u = clamp01(ti / FALL);
          const startBottom = viewport.height / 2 + half * 0.4; // fully above the top edge
          bottom = lerp(startBottom, restBottom, u * u); // gravity: distance grows with the square of time
          sy = 1 + 0.14 * u * u; // stretches as it speeds up
          settled = 0;
        } else {
          const tau = ti - FALL;
          if (!impacted.current) { impacted.current = true; onImpact?.(); }
          // Damped spring that starts stretched, squashes hard, then rebounds.
          sy = 1 + Math.exp(-4.5 * tau) * (0.14 * Math.cos(17 * tau) - 0.45 * Math.sin(17 * tau));
          bottom = restBottom + Math.abs(Math.sin(9 * tau)) * Math.exp(-5.5 * tau) * viewport.height * 0.06;
          settled = clamp01((tau - 0.5) / 0.6);
          // Two ripples spread out from the landing point.
          ripples.current.forEach((mesh, i) => {
            if (!mesh) return;
            const r = tau - 0.1 * i;
            if (r <= 0 || r >= 1) { mesh.visible = false; return; }
            const e = 1 - Math.pow(1 - r, 3);
            mesh.visible = true;
            mesh.scale.setScalar(fit * (0.7 + 2.4 * e));
            mesh.material.opacity = (1 - r) * 0.5;
          });
        }
      }
      const sx = 1 - (sy - 1) * 0.55;
      g.position.y = bottom + (sy * HEIGHT * fit) / 2 + (animate ? Math.sin(t * 0.9) * 0.05 * fit * settled : 0);
      g.scale.set(fit * sx * (1 + labelSquash), fit * sy * (1 - labelSquash), fit * sx * (1 + labelSquash));
    }

    // Keep drawing while anything is still moving; otherwise the loop can idle.
    if (!animate && (Math.abs(tx - g.rotation.x) > 0.001 || Math.abs(ty - g.rotation.y) > 0.001 || kick.current > 0.01)) state.invalidate();
  });

  return (
    <>
      <group ref={group} position={[0, intro ? 100 : 0, 0]}>
        <group position={[0, SHIFT, 0]}>
          <mesh geometry={geometry}>
            <DropMaterial />
          </mesh>
          {(label || mark) && <LabelDecal label={label} mark={mark} />}
        </group>
      </group>
      {intro && [0, 1].map((i) => (
        <mesh key={i} ref={(m) => { ripples.current[i] = m; }} position={[0, restBottom, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
          <ringGeometry args={[0.94, 1, 96]} />
          <meshBasicMaterial color="#e63348" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

export default function DropScene({ label, mark, animate = true, interactive = true, intro = false, onImpact, onReady }) {
  const readyCalled = useRef(false);
  const camera = useMemo(() => ({ position: [0, 0, 7], fov: 30 }), []);
  return (
    <Canvas
      frameloop={animate ? 'always' : 'demand'}
      dpr={[1, 1.75]}
      camera={camera}
      gl={{ alpha: true, antialias: true, powerPreference: 'default' }}
      style={{ width: '100%', height: '100%', background: 'transparent' }}
      onCreated={() => {
        if (!readyCalled.current) { readyCalled.current = true; onReady?.(); }
      }}
    >
      <Studio />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-3, 4, 5]} intensity={2.2} />
      <pointLight position={[3, -1, -3]} intensity={18} color="#ff7a8c" />
      <Drop label={label} mark={mark} animate={animate} interactive={interactive} intro={intro} onImpact={onImpact} />
    </Canvas>
  );
}
