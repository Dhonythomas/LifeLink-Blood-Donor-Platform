import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, LatheGeometry, PMREMGenerator, SRGBColorSpace, Vector2 } from 'three';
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

export const BOTTOM = -1; // lowest point of the drop
export const TIP = toY(2.5); // highest point
export const HEIGHT = TIP - BOTTOM;
export const SHIFT = -(TIP + BOTTOM) / 2; // centres the drop vertically on its origin

function dropProfile(baseSteps, shoulderSteps) {
  const pts = [];
  // Round base: a half circle from the bottom up to the widest point.
  for (let i = 0; i <= baseSteps; i++) {
    const a = -Math.PI / 2 + (i / baseSteps) * (Math.PI / 2);
    pts.push(new Vector2(Math.cos(a), Math.sin(a)));
  }
  // Shoulder: the cubic curve from the widest point up to the tip, 43,36.5 -> 24,2.5.
  const p0 = [43, 36.5], p1 = [43, 23], p2 = [25.8, 2.5], p3 = [24, 2.5];
  for (let i = 1; i <= shoulderSteps; i++) {
    const t = i / shoulderSteps, u = 1 - t;
    const px = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const py = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    pts.push(new Vector2(Math.max(toX(px), 0), toY(py)));
  }
  return pts;
}

// One shared geometry per quality level, kept for the life of the page (they are small and every scene reuses them).
const cache = {};
export function getDropGeometry(quality = 'high') {
  if (!cache[quality]) {
    cache[quality] = quality === 'high'
      ? new LatheGeometry(dropProfile(24, 48), 96)
      : new LatheGeometry(dropProfile(10, 20), 28);
  }
  return cache[quality];
}

/* ---------- labels painted onto the drop ---------- */

const SIZE = 512;
export const SPAN = 1.7; // how much of the drop's face (in radians) the label texture covers

/** Draws the label (a blood group, the logo's pulse line, or a check mark) on a transparent canvas. */
function paintLabel(ctx, { label, mark, font }) {
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.save();
  ctx.shadowColor = 'rgba(70, 0, 14, 0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  const unit = SIZE / SPAN; // pixels per radian, roughly per unit near the middle of the face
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
  } else if (mark === 'check') {
    const pt = ([x, y]) => [SIZE / 2 + x * unit, SIZE / 2 + y * unit];
    const path = [[-0.3, 0.02], [-0.08, 0.26], [0.32, -0.22]].map(pt);
    ctx.lineWidth = unit * 0.17;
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

export function useLabelTexture({ label, mark }) {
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

/** A patch of a slightly larger sphere, so the label hugs the curve of the drop's round base. */
export function LabelDecal({ label, mark }) {
  const texture = useLabelTexture({ label, mark });
  const half = SPAN / 2;
  return (
    <mesh>
      <sphereGeometry args={[1.008, 48, 48, Math.PI / 2 - half, SPAN, Math.PI / 2 - half, SPAN]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/* ---------- material, lighting, glow ---------- */

export function DropMaterial({ color = '#c8102e', emissive = '#4a0010', emissiveIntensity = 0.55, ...rest }) {
  return (
    <meshPhysicalMaterial
      color={color}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
      roughness={0.2}
      metalness={0}
      clearcoat={1}
      clearcoatRoughness={0.08}
      envMapIntensity={1.15}
      {...rest}
    />
  );
}

/** A small studio-style reflection map, generated in code so nothing is downloaded. */
export function Studio() {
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

/** A soft white radial gradient, used for glows and contact shadows. */
export function useGlowTexture() {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/* ---------- small maths helpers ---------- */

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
