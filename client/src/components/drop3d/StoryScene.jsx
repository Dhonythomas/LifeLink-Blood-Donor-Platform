import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, CanvasTexture, Color, Object3D, SRGBColorSpace, Vector3 } from 'three';
import { DropMaterial, LabelDecal, Studio, clamp01, getDropGeometry, lerp, smooth, useGlowTexture } from './shared.jsx';

/*
 * The scroll story. `progress` (0 to 1) comes from how far the visitor has scrolled through the section.
 *   0.00 – 0.22  a family needs A+ blood: one drop, beating
 *   0.22 – 0.56  the camera pulls back, donors appear, a wave alerts the compatible ones
 *   0.56 – 0.80  one donor says yes and arcs across to the patient
 *   0.80 – 1.00  the two join, the request turns into a tick
 */

const DIM = new Color('#4d1c29');
const LIT = new Color('#ff4a63');
const PATIENT_S = 0.85; // the patient drop's radius
const DONOR_S = 0.21;
const RESP_S = 0.42;

const P0 = [3.9, 0, 2.1]; // where the responding donor starts (on the right, away from the words)
const CTRL = [2.9, 3.7, 1.6]; // control point that gives the arc its height
const P1 = [1.5, 0, 0.5]; // where it lands, beside the patient

function bezier(u, out) {
  const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
  return out.set(a * P0[0] + b * CTRL[0] + c * P1[0], a * P0[1] + b * CTRL[1] + c * P1[1], a * P0[2] + b * CTRL[2] + c * P1[2]);
}

// Camera path: [progress, position, look-at target].
const CAMERA = [
  [0.0, [0.0, 2.4, 6.6], [0, 1.15, 0]],
  [0.22, [0.0, 2.6, 6.1], [0, 1.15, 0]],
  [0.5, [0.0, 9.8, 12.0], [0, 0.2, 0]],
  [0.78, [1.3, 6.2, 8.6], [0.8, 0.8, 0.6]],
  [1.0, [0.0, 3.2, 7.0], [0, 1.2, 0]],
];

function cameraAt(x, pos, look) {
  let i = 0;
  while (i < CAMERA.length - 2 && x > CAMERA[i + 1][0]) i++;
  const [a, pa, la] = CAMERA[i];
  const [b, pb, lb] = CAMERA[i + 1];
  const t = smooth(a, b, x);
  pos.set(lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t), lerp(pa[2], pb[2], t));
  look.set(lerp(la[0], lb[0], t), lerp(la[1], lb[1], t), lerp(la[2], lb[2], t));
}

/** Small seeded random numbers, so the donors are laid out the same way every visit. */
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildDonors(count = 46) {
  const rnd = mulberry32(7);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < 4000) {
    const ang = rnd() * Math.PI * 2;
    const r = 2.1 + Math.sqrt(rnd()) * 4.2;
    const x = Math.cos(ang) * r * 1.2;
    const z = Math.sin(ang) * r;
    if (Math.hypot(x - P0[0], z - P0[2]) < 1.3) continue; // keep clear of the responder
    if (out.some((d) => Math.hypot(d.x - x, d.z - z) < 0.95)) continue;
    out.push({ x, z, dist: Math.hypot(x, z), appear: rnd(), compatible: rnd() < 0.42 });
  }
  return out;
}

/** The city floor: faint rings and ticks that fade out at the edge. */
function useGroundTexture() {
  const texture = useMemo(() => {
    const S = 1024, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const mid = S / 2;
    const disc = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
    disc.addColorStop(0, 'rgba(150,30,55,0.34)');
    disc.addColorStop(1, 'rgba(150,30,55,0.04)');
    g.fillStyle = disc;
    g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,170,185,0.16)';
    g.lineWidth = 2;
    for (let i = 1; i <= 8; i++) { g.beginPath(); g.arc(mid, mid, (mid / 8) * i - 2, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = 'rgba(255,170,185,0.07)';
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      g.beginPath(); g.moveTo(mid + Math.cos(a) * 40, mid + Math.sin(a) * 40); g.lineTo(mid + Math.cos(a) * mid, mid + Math.sin(a) * mid); g.stroke();
    }
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createRadialGradient(mid, mid, mid * 0.45, mid, mid, mid);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, S, S);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

const tmpPos = new Vector3();
const tmpLook = new Vector3();
const tmpBez = new Vector3();
const dummy = new Object3D();
const tmpColor = new Color();

function World({ progress }) {
  const { camera, size } = useThree();
  const highGeo = getDropGeometry('high');
  const lowGeo = getDropGeometry('low');
  const donors = useMemo(() => buildDonors(), []);
  const glowTex = useGlowTexture();
  const groundTex = useGroundTexture();

  const smoothP = useRef(0);
  const patient = useRef();
  const patientMat = useRef();
  const responder = useRef();
  const donorMesh = useRef();
  const glowMesh = useRef();
  const trailMesh = useRef();
  const waves = useRef([]);
  const flash = useRef();
  const ping = useRef();
  const halo = useRef();
  const doneRef = useRef(false);
  const [done, setDone] = useState(false);

  // Shift the picture to the right so the text on the left has room.
  useEffect(() => {
    camera.setViewOffset(size.width, size.height, -size.width * 0.14, 0, size.width, size.height);
    camera.updateProjectionMatrix();
    return () => { camera.clearViewOffset(); camera.updateProjectionMatrix(); };
  }, [camera, size.width, size.height]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    // Ease towards the scroll position so the film glides instead of stepping.
    smoothP.current += (progress.current - smoothP.current) * (1 - Math.pow(0.0008, dt));
    const x = smoothP.current;

    // --- camera ---
    cameraAt(x, tmpPos, tmpLook);
    tmpPos.x += Math.sin(t * 0.2) * 0.15;
    camera.position.copy(tmpPos);
    camera.lookAt(tmpLook);

    // --- patient ---
    const phase = t % 1.4;
    const beat = Math.exp(-(((phase - 0.1) / 0.05) ** 2)) + 0.65 * Math.exp(-(((phase - 0.32) / 0.06) ** 2));
    const join = smooth(0.8, 0.9, x);
    const joinBump = Math.sin(join * Math.PI) * 0.16;
    const ps = PATIENT_S * (1 + 0.045 * beat + joinBump);
    if (patient.current) {
      patient.current.position.set(0, ps, 0);
      patient.current.scale.setScalar(ps);
      patient.current.rotation.y = Math.atan2(camera.position.x, camera.position.z);
    }
    if (patientMat.current) patientMat.current.emissiveIntensity = lerp(0.5, 1.15, smooth(0.82, 0.95, x)) + beat * 0.25;
    if (halo.current) {
      halo.current.material.opacity = 0.35 + 0.25 * beat + 0.4 * smooth(0.82, 0.95, x);
      halo.current.scale.setScalar(lerp(5.2, 9.5, smooth(0.82, 0.98, x)));
    }
    const isDone = x > 0.88;
    if (isDone !== doneRef.current) { doneRef.current = isDone; setDone(isDone); }

    // --- the ping that runs outwards from the patient on each heartbeat (first stage only) ---
    if (ping.current) {
      const f = phase / 1.4;
      const vis = 1 - smooth(0.2, 0.3, x);
      ping.current.visible = vis > 0.01;
      ping.current.scale.setScalar(0.9 + f * 3.6);
      ping.current.material.opacity = 0.4 * (1 - f) * vis;
    }

    // --- the alert wave, as three rings one behind the other ---
    const W = smooth(0.34, 0.56, x) * 9;
    const waveFade = 1 - smooth(0.56, 0.62, x);
    waves.current.forEach((m, i) => {
      if (!m) return;
      const r = W - i * 1.15;
      m.visible = r > 0.2 && waveFade > 0.01;
      if (!m.visible) return;
      m.scale.setScalar(r);
      m.material.opacity = 0.6 * (1 - Math.min(r / 9, 1)) * waveFade;
    });

    // --- donors ---
    const dm = donorMesh.current, gm = glowMesh.current;
    if (dm && gm) {
      donors.forEach((d, i) => {
        const appear = smooth(0.23 + d.appear * 0.07, 0.31 + d.appear * 0.07, x);
        const reach = clamp01((W - d.dist) / 0.9); // 0 before the wave arrives, 1 once it has passed
        const lit = d.compatible ? smooth(0, 1, reach) : 0;
        const hop = Math.sin(reach * Math.PI) * (d.compatible ? 0.4 : 0.07) * appear;
        const s = DONOR_S * appear * (1 + lit * 0.18);
        dummy.position.set(d.x, s + hop, d.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(Math.max(s, 0.0001));
        dummy.updateMatrix();
        dm.setMatrixAt(i, dummy.matrix);
        tmpColor.copy(DIM).lerp(LIT, lit);
        dm.setColorAt(i, tmpColor);
        // glow on the floor beneath a donor who has been alerted
        dummy.position.set(d.x, 0.03, d.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.setScalar(Math.max(lit * appear * 1.7, 0.0001));
        dummy.updateMatrix();
        gm.setMatrixAt(i, dummy.matrix);
      });
      dm.instanceMatrix.needsUpdate = true;
      if (dm.instanceColor) dm.instanceColor.needsUpdate = true;
      gm.instanceMatrix.needsUpdate = true;
    }

    // --- the donor who says yes ---
    const r = responder.current;
    if (r) {
      const appear = smooth(0.3, 0.37, x);
      const u = smooth(0.58, 0.8, x);
      const absorb = smooth(0.8, 0.9, x);
      bezier(u, tmpBez);
      const stretch = 1 + 0.22 * Math.sin(u * Math.PI);
      let s = RESP_S * appear * (1 - absorb);
      if (u > 0 && u < 1) s *= 1 + 0.2 * Math.sin(u * Math.PI);
      const px = lerp(tmpBez.x, 0, absorb), pz = lerp(tmpBez.z, 0, absorb);
      const py = lerp(tmpBez.y + s, PATIENT_S, absorb);
      r.position.set(px, py, pz);
      r.scale.set(Math.max(s, 0.0001), Math.max(s * stretch, 0.0001), Math.max(s, 0.0001));
      r.rotation.y = Math.atan2(camera.position.x - px, camera.position.z - pz);
      // Gentle hop when the wave first reaches it.
      const reach = clamp01((W - Math.hypot(P0[0], P0[2])) / 0.9);
      if (u === 0) r.position.y += Math.sin(reach * Math.PI) * 0.45 * appear;
    }

    // --- the trail it leaves in the air ---
    const tm = trailMesh.current;
    if (tm) {
      const u = smooth(0.58, 0.8, x);
      for (let k = 0; k < 18; k++) {
        const uk = clamp01(u - k * 0.022);
        bezier(uk, tmpBez);
        const vis = u > 0.01 && u < 0.985 && uk > 0 ? 1 : 0;
        dummy.position.copy(tmpBez);
        dummy.position.y += RESP_S * 0.8;
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(Math.max(0.075 * (1 - k / 18) * vis, 0.0001));
        dummy.updateMatrix();
        tm.setMatrixAt(k, dummy.matrix);
      }
      tm.instanceMatrix.needsUpdate = true;
    }

    // --- the flash that spreads out when the two join ---
    if (flash.current) {
      const f = smooth(0.8, 0.97, x);
      flash.current.visible = f > 0.01 && f < 0.995;
      flash.current.scale.setScalar(0.9 + f * 8);
      flash.current.material.opacity = (1 - f) * 0.8;
    }
  });

  return (
    <>
      {/* floor and glow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[10, 96]} />
        <meshBasicMaterial map={groundTex} transparent depthWrite={false} />
      </mesh>
      <mesh ref={halo} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glowTex} color="#ff3b57" transparent opacity={0.4} depthWrite={false} blending={AdditiveBlending} />
      </mesh>

      {/* rings */}
      <mesh ref={ping} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[0.97, 1, 128]} />
        <meshBasicMaterial color="#ff7a8c" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => { waves.current[i] = m; }} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} visible={false}>
          <ringGeometry args={[0.985, 1, 160]} />
          <meshBasicMaterial color="#ff7a8c" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
        </mesh>
      ))}
      <mesh ref={flash} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} visible={false}>
        <ringGeometry args={[0.93, 1, 160]} />
        <meshBasicMaterial color="#ffd0d6" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
      </mesh>

      {/* the patient */}
      <group ref={patient}>
        <mesh geometry={highGeo}>
          <DropMaterial ref={patientMat} />
        </mesh>
        <LabelDecal label={done ? undefined : 'A+'} mark={done ? 'check' : undefined} />
      </group>

      {/* the donors */}
      <instancedMesh ref={donorMesh} args={[lowGeo, undefined, donors.length]} frustumCulled={false}>
        <DropMaterial color="#ffffff" emissive="#2a0008" emissiveIntensity={0.5} />
      </instancedMesh>
      <instancedMesh ref={glowMesh} args={[undefined, undefined, donors.length]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glowTex} color="#ff4a63" transparent opacity={0.85} depthWrite={false} blending={AdditiveBlending} />
      </instancedMesh>

      {/* the donor who says yes */}
      <group ref={responder}>
        <mesh geometry={highGeo}>
          <DropMaterial color="#ff3b57" />
        </mesh>
        <LabelDecal label="O+" />
      </group>
      <instancedMesh ref={trailMesh} args={[undefined, undefined, 18]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshBasicMaterial color="#ffb3bd" transparent opacity={0.9} depthWrite={false} blending={AdditiveBlending} />
      </instancedMesh>
    </>
  );
}

export default function StoryScene({ progress, animate = true, onReady }) {
  const readyCalled = useRef(false);
  const camera = useMemo(() => ({ position: [0, 2.4, 6.6], fov: 32, near: 0.1, far: 80 }), []);
  return (
    <Canvas
      frameloop={animate ? 'always' : 'demand'}
      dpr={[1, 1.5]}
      camera={camera}
      gl={{ alpha: true, antialias: true }}
      style={{ width: '100%', height: '100%', background: 'transparent' }}
      onCreated={() => {
        if (!readyCalled.current) { readyCalled.current = true; onReady?.(); }
      }}
    >
      <Studio />
      <ambientLight intensity={0.3} />
      <directionalLight position={[-4, 8, 6]} intensity={2} />
      <pointLight position={[0, 3, 2.5]} intensity={22} color="#ff9aa8" />
      <World progress={progress} />
    </Canvas>
  );
}
