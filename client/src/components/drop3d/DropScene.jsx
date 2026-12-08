import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  CanvasTexture,
  Color,
  LatheGeometry,
  PMREMGenerator,
  SRGBColorSpace,
  Vector2,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/*
 * The drop is the same outline as the logo (see Logo.jsx / blood.jsx), revolved around its
 * vertical axis. Coordinates below are the SVG path's, converted so the round base has radius 1.
 */
const CX = 24;
const CY = 36.5;
const R = 19;
const toX = (px) => (px - CX) / R;
const toY = (py) => -(py - CY) / R;
const HEIGHT = toY(2.5) - toY(CY + R); // tip to bottom
const SHIFT = -(toY(2.5) + toY(CY + R)) / 2; // centres the drop vertically

function dropProfile() {
  const pts = [];
  // Round base: a half circle from the bottom up to the widest point.
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * (Math.PI / 2);
    pts.push(new Vector2(Math.cos(a), Math.sin(a)));
  }
  // Shoulder: the cubic curve from the widest point up to the tip, 43,36.5 -> 24,2.5.
  const p0 = [43, 36.5], p1 = [43, 23], p2 = [25.8, 2.5], p3 = [24, 2.5];
  for (let i = 1; i <= 48; i++) {
    const t = i / 48, u = 1 - t;
    const px = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const py = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    pts.push(new Vector2(Math.max(toX(px), 0), toY(py)));
  }
  return pts;
}

const SIZE = 512;
const SPAN = 1.7; // how much of the drop's face (in radians) the label texture covers

/** Draws the label (a blood group, or the logo's pulse line) on a transparent canvas. */
function paintLabel(ctx, { label, mark, font }) {
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.save();
  ctx.shadowColor = 'rgba(70, 0, 14, 0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  const unit = SIZE / SPAN; // pixels per radian ≈ per unit near the middle of the face
  if (mark === 'pulse') {
    // The same pulse line as the logo: M10.5 19.5h3l1.5-3 2.5 6 1.5-3h2.5, centred on (16, 19.5).
    const k = unit / 10;
    const pt = ([x, y]) => [SIZE / 2 + (x - 16) * k, SIZE / 2 + (y - 18.5) * k];
    const path = [[10.5, 19.5], [13.5, 19.5], [15, 16.5], [17.5, 22.5], [19, 19.5], [21.5, 19.5]].map(pt);
    ctx.lineWidth = 1.8 * k;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  } else if (label) {
    const maxW = unit * 0.95;
    let size = unit * 0.62;
    ctx.font = `700 ${size}px ${font}`;
    const w = ctx.measureText(label).width;
    if (w > maxW) {
      size *= maxW / w;
      ctx.font = `700 ${size}px ${font}`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // Optical centring: cap height is roughly 0.7 of the font size.
    ctx.fillText(label, SIZE / 2, SIZE / 2 + size * 0.35);
  }
  ctx.restore();
}

function useLabelTexture({ label, mark }) {
  const { invalidate } = useThree();
  const state = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return { canvas, texture };
  }, []);

  useEffect(() => {
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'sans-serif';
    const draw = () => {
      paintLabel(state.canvas.getContext('2d'), { label, mark, font });
      state.texture.needsUpdate = true;
      invalidate();
    };
    draw();
    // The display font may still be loading on a first visit; paint again once it is ready.
    let live = true;
    document.fonts?.ready.then(() => live && draw());
    return () => { live = false; };
  }, [label, mark, state, invalidate]);

  useEffect(() => () => state.texture.dispose(), [state]);
  return state.texture;
}

/** A small studio-style reflection map, generated in code so nothing is downloaded. */
function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Drop({ label, mark, animate, interactive }) {
  const group = useRef();
  const kick = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const prevLabel = useRef(label);
  const { viewport, invalidate, gl } = useThree();
  const geometry = useMemo(() => new LatheGeometry(dropProfile(), 96), []);
  const texture = useLabelTexture({ label, mark });
  const tint = useMemo(() => new Color('#4a0010'), []);

  useEffect(() => () => geometry.dispose(), [geometry]);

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

  // Fit whatever box the canvas was given.
  const fit = Math.min((viewport.height * 0.92) / HEIGHT, (viewport.width * 0.92) / 2);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const k = 1 - Math.pow(0.001, dt); // frame-rate independent smoothing
    const tx = animate ? pointer.current.y * 0.18 + Math.sin(t * 0.5) * 0.04 : 0;
    const ty = animate ? pointer.current.x * 0.38 + Math.sin(t * 0.35) * 0.14 : -0.12;
    g.rotation.x += (tx - g.rotation.x) * k;
    g.rotation.y += (ty - g.rotation.y) * k;
    g.position.y = animate ? Math.sin(t * 0.9) * 0.05 * fit : 0;
    kick.current *= Math.pow(0.02, dt);
    const squash = Math.sin(t * 22) * kick.current * 0.07;
    g.scale.set(fit * (1 + squash), fit * (1 - squash), fit * (1 + squash));
    // Keep drawing while anything is still moving; otherwise the loop can idle.
    if (!animate && (Math.abs(tx - g.rotation.x) > 0.001 || Math.abs(ty - g.rotation.y) > 0.001 || kick.current > 0.01)) state.invalidate();
  });

  const half = SPAN / 2;
  return (
    <group ref={group}>
      <group position={[0, SHIFT, 0]}>
        <mesh geometry={geometry}>
          <meshPhysicalMaterial
            color="#c8102e"
            emissive={tint}
            emissiveIntensity={0.55}
            roughness={0.2}
            metalness={0}
            clearcoat={1}
            clearcoatRoughness={0.08}
            envMapIntensity={1.15}
          />
        </mesh>
        {(label || mark) && (
          // A patch of a slightly larger sphere, so the label hugs the curve of the drop.
          <mesh>
            <sphereGeometry args={[1.008, 48, 48, Math.PI / 2 - half, SPAN, Math.PI / 2 - half, SPAN]} />
            <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}

export default function DropScene({ label, mark, animate = true, interactive = true, onReady }) {
  const readyCalled = useRef(false);
  return (
    <Canvas
      frameloop={animate ? 'always' : 'demand'}
      dpr={[1, 1.75]}
      camera={{ position: [0, 0, 7], fov: 30 }}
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
      <Drop label={label} mark={mark} animate={animate} interactive={interactive} />
    </Canvas>
  );
}
