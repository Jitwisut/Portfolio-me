import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Materials } from "./materials";
import type { motion as Motion } from "@/lib/store";

/**
 * The Digital Architect — an original humanoid built from lathed,
 * sculpted parts. Faces +z, feet at y = 0, about 1.87 m tall.
 *
 * Every joint is a pivot Object3D so poses are plain Euler rotations,
 * blended between HOLD (looking at the display in its right hand) and
 * OFFER (head to camera, arm forward) by `motion.activate`.
 */

type V3 = [number, number, number];
type Pose = {
  hips: V3;
  chest: V3;
  neck: V3;
  head: V3;
  shR: V3;
  elR: V3;
  wrR: V3;
  shL: V3;
  elL: V3;
  wrL: V3;
  curlR: number;
  curlL: number;
};

const HOLD: Pose = {
  hips: [0, 0.06, 0.025],
  chest: [0.03, -0.1, -0.01],
  neck: [0.08, -0.12, 0],
  head: [0.24, -0.26, 0.05],
  shR: [-0.34, 0.1, -0.16],
  elR: [-1.24, 0.12, 0],
  wrR: [-0.06, 0.1, 0.04],
  shL: [0.06, 0, 0.09],
  elL: [-0.26, 0, 0],
  wrL: [0, -0.3, 0],
  curlR: 0.22,
  curlL: 0.55,
};

const OFFER: Pose = {
  hips: [0, 0.02, 0.015],
  chest: [-0.02, -0.2, 0],
  neck: [0.02, -0.06, 0],
  head: [0.02, -0.02, 0],
  shR: [-0.92, 0.18, -0.12],
  elR: [-0.58, 0.1, 0],
  wrR: [-0.12, 0.08, 0.04],
  shL: [0.08, 0, 0.12],
  elL: [-0.3, 0, 0],
  wrL: [0, -0.3, 0],
  curlR: 0.08,
  curlL: 0.55,
};

/** Closing shot: palm raised toward the viewer, holding a few stars. */
const GREET: Pose = {
  hips: [0, -0.04, -0.01],
  chest: [-0.03, -0.12, 0.02],
  neck: [0.0, -0.05, 0],
  head: [-0.04, -0.05, 0.04],
  shR: [-0.72, 0.3, -0.22],
  elR: [-0.78, 0.12, 0],
  wrR: [-0.08, 0.1, 0.04],
  shL: [0.08, 0, 0.14],
  elL: [-0.36, 0, 0],
  wrL: [0, -0.3, 0],
  curlR: 0.14,
  curlL: 0.5,
};

/** Stars pour in: right palm raised high, head tilted up to it. */
const SUMMON: Pose = {
  hips: [0, 0, 0],
  chest: [-0.12, -0.08, 0],
  neck: [-0.12, -0.05, 0],
  head: [-0.32, -0.12, 0.04],
  shR: [-2.25, 0.25, -0.32],
  elR: [-0.42, 0.1, 0],
  wrR: [-0.55, 0.1, 0.0],
  shL: [0.12, 0, 0.32],
  elL: [-0.5, 0, 0],
  wrL: [0, -0.3, 0],
  curlR: 0.05,
  curlL: 0.25,
};

/* ---------- geometry helpers ---------- */

function smooth(points: [number, number][], n = 56) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([r, y]) => new THREE.Vector3(r, y, 0)),
    false,
    "centripetal"
  );
  return curve.getPoints(n).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
}

function lathe(
  profile: THREE.Vector2[],
  seg = 48,
  phiStart = 0,
  phiLength = Math.PI * 2
) {
  const g = new THREE.LatheGeometry(profile, seg, phiStart, phiLength);
  g.computeVertexNormals();
  return g;
}

/** Sub-range of a smoothed profile, for plates cut from the same surface. */
function band(profile: THREE.Vector2[], y0: number, y1: number, n = 12) {
  const rAt = (y: number) => {
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1];
      const b = profile[i];
      if ((y >= a.y && y <= b.y) || (y <= a.y && y >= b.y)) {
        const t = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
        return a.x + (b.x - a.x) * t;
      }
    }
    return profile[profile.length - 1].x;
  };
  return Array.from({ length: n + 1 }, (_, i) => {
    const y = y0 + ((y1 - y0) * i) / n;
    return new THREE.Vector2(rAt(y), y);
  });
}

/** Tapered, capped limb hanging from y = 0 down to y = -len. */
function limb(len: number, r1: number, r2: number, bulge = 0) {
  return lathe(limbProfile(len, r1, r2, bulge), 28);
}

/** Open armour shell around a limb, leaving a seam of width `gap` (radians) at `seamPhi`. */
function shellOf(len: number, r1: number, r2: number, bulge: number, seamPhi: number, gap: number, y0 = 0.15, y1 = 0.9) {
  const prof = limbProfile(len, r1, r2, bulge).filter((p) => p.y <= -len * y0 && p.y >= -len * y1);
  return lathe(prof, 32, seamPhi + gap / 2, Math.PI * 2 - gap);
}

function limbProfile(len: number, r1: number, r2: number, bulge = 0) {
  const pts: [number, number][] = [[0, -len - r2 * 0.75]];
  for (let i = 1; i <= 4; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / 4);
    pts.push([r2 * Math.cos(a), -len + r2 * 0.75 * Math.sin(a)]);
  }
  for (let i = 1; i < 18; i++) {
    const t = i / 18;
    pts.push([r2 + (r1 - r2) * t + bulge * Math.sin(Math.PI * t), -len + len * t]);
  }
  for (let i = 0; i <= 4; i++) {
    const a = (Math.PI / 2) * (i / 4);
    pts.push([r1 * Math.cos(a), r1 * 0.75 * Math.sin(a)]);
  }
  return pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
}

const sphere = (r: number, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h);

/* ---------- robot ---------- */

export class Robot {
  root = new THREE.Group();
  /** World-space point the floating display hovers over. */
  displayAnchor = new THREE.Object3D();
  private j: Record<string, THREE.Object3D> = {};
  private fingers: { R: THREE.Object3D[][]; L: THREE.Object3D[][] } = { R: [], L: [] };
  private thumbs: { R: THREE.Object3D[]; L: THREE.Object3D[] } = { R: [], L: [] };
  private headTick = 0;
  private headTickTarget = 0;
  private m: Materials;
  meshes: THREE.Mesh[] = [];

  constructor(m: Materials) {
    this.m = m;
    this.build();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        this.meshes.push(o);
        if (!(o.material instanceof THREE.MeshBasicMaterial)) {
          o.castShadow = true;
        }
      }
    });
  }

  private add(parent: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, p?: V3, s?: V3, r?: V3) {
    const mesh = new THREE.Mesh(g, mat);
    if (p) mesh.position.set(...p);
    if (s) mesh.scale.set(...s);
    if (r) mesh.rotation.set(...r);
    parent.add(mesh);
    return mesh;
  }

  private pivot(name: string, parent: THREE.Object3D, p: V3) {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(...p);
    parent.add(o);
    this.j[name] = o;
    return o;
  }

  private build() {
    const { chrome, shell, titanium, frame, visor, accents } = this.m;
    const TAU = Math.PI * 2;

    /* ---------- pelvis ---------- */
    const hips = this.pivot("hips", this.root, [0, 1.0, 0]);
    const pelvis = smooth([
      [0.04, -0.1],
      [0.1, -0.095],
      [0.132, -0.06],
      [0.14, -0.015],
      [0.128, 0.025],
      [0.1, 0.045],
      [0.05, 0.052],
      [0, 0.053],
    ]);
    this.add(hips, lathe(pelvis), frame, [0, 0, 0], [1.12, 1, 0.8]);
    this.add(hips, lathe(band(pelvis, -0.088, 0.03), 40, -0.72, 1.44), chrome, [0, 0, 0], [1.17, 1, 0.85]);
    this.add(hips, lathe(band(pelvis, -0.07, 0.03), 40, Math.PI - 0.95, 1.9), chrome, [0, 0, 0], [1.17, 1, 0.85]);
    for (const s of [-1, 1]) {
      this.add(hips, new THREE.CylinderGeometry(0.046, 0.046, 0.04, 28), titanium, [s * 0.142, -0.058, 0], undefined, [0, 0, Math.PI / 2]);
      // Tasset: a curved plate guarding the hip joint from the outside.
      const phi0 = s > 0 ? Math.PI - 0.95 : -0.95;
      this.add(hips, new THREE.SphereGeometry(0.08, 32, 16, phi0, 1.9, Math.PI * 0.28, Math.PI * 0.42), chrome, [s * 0.128, -0.07, 0], [0.7, 1.25, 1]);
    }

    /* ---------- legs ---------- */
    for (const [side, s] of [["R", -1], ["L", 1]] as const) {
      const hip = this.pivot(`hip${side}`, hips, [s * 0.095, -0.06, 0]);
      this.add(hip, sphere(0.056), titanium);
      this.add(hip, limb(0.43, 0.054, 0.042, 0.004), frame);
      // Thigh armour: broad at the hip, tapering to the knee; seam at the inner-back.
      this.add(hip, shellOf(0.43, 0.076, 0.052, 0.012, -s * 2.36, 1.05, 0.05, 0.88), chrome);
      const knee = this.pivot(`knee${side}`, hip, [0, -0.45, 0]);
      this.add(knee, sphere(0.046), titanium);
      this.add(knee, new RoundedBoxGeometry(0.072, 0.088, 0.036, 3, 0.016), chrome, [0, 0.006, 0.046], undefined, [-0.12, 0, 0]);
      this.add(knee, limb(0.41, 0.045, 0.031, 0.006), frame);
      // Shin plate with a calf swell; seam on the inner side.
      this.add(knee, shellOf(0.41, 0.064, 0.04, 0.02, -s * Math.PI * 0.5, 0.95, 0.08, 0.86), chrome);
      this.add(knee, new THREE.BoxGeometry(0.0035, 0.2, 0.0035), accents[2], [0, -0.19, 0.0705]);
      const ankle = this.pivot(`ankle${side}`, knee, [0, -0.43, 0]);
      this.add(ankle, sphere(0.032), titanium);
      this.add(ankle, new RoundedBoxGeometry(0.088, 0.05, 0.135, 3, 0.02), chrome, [0, -0.034, 0.075]);
      this.add(ankle, new RoundedBoxGeometry(0.082, 0.062, 0.09, 3, 0.022), chrome, [0, -0.028, -0.02]);
      this.add(ankle, new RoundedBoxGeometry(0.094, 0.012, 0.245, 2, 0.005), frame, [0, -0.058, 0.04]);
    }

    /* ---------- abdomen ---------- */
    const spine = this.pivot("spine", hips, [0, 0.07, 0]);
    const core = smooth([
      [0.085, -0.04],
      [0.09, 0.02],
      [0.1, 0.08],
      [0.11, 0.13],
    ]);
    this.add(spine, lathe(core), frame, [0, 0, 0], [1.12, 1, 0.84]);
    // Segmented abdominal plates — the waist stays narrow and articulated.
    [0.1, 0.106, 0.113].forEach((r, i) => {
      const seg = smooth([
        [r * 0.96, -0.014],
        [r * 1.04, 0],
        [r, 0.014],
      ], 10);
      this.add(spine, lathe(seg, 40, -0.95, 1.9), chrome, [0, -0.005 + i * 0.034, 0], [1.16, 1, 0.86]);
      this.add(spine, lathe(seg, 40, Math.PI - 0.8, 1.6), chrome, [0, -0.005 + i * 0.034, 0], [1.16, 1, 0.86]);
    });

    /* ---------- chest ---------- */
    const chest = this.pivot("chest", spine, [0, 0.2, 0]);
    const torso = smooth([
      [0.09, -0.13],
      [0.11, -0.09],
      [0.14, -0.02],
      [0.168, 0.06],
      [0.178, 0.13],
      [0.165, 0.2],
      [0.13, 0.25],
      [0.08, 0.28],
      [0, 0.285],
    ]);
    const TS: V3 = [1.3, 1, 0.72];
    this.add(chest, lathe(torso), frame, [0, 0, 0], TS);
    const armour = smooth([
      [0.118, -0.06],
      [0.15, 0.0],
      [0.182, 0.07],
      [0.19, 0.13],
      [0.176, 0.195],
      [0.14, 0.24],
      [0.095, 0.265],
    ]);
    const AS: V3 = [1.34, 1, 0.77];
    // Pectoral plates split at the sternum; back plate; a V-taper overall.
    this.add(chest, lathe(armour, 48, 0.045, 1.18), chrome, [0, 0, 0], AS);
    this.add(chest, lathe(armour, 48, -1.225, 1.18), chrome, [0, 0, 0], AS);
    this.add(chest, lathe(band(armour, -0.03, 0.25), 48, Math.PI - 1.3, 2.6), chrome, [0, 0, 0], AS);
    // Titanium ribs on the flanks, visible between front and back plates.
    for (let k = 0; k < 5; k++) {
      const y = -0.085 + k * 0.034;
      const rib = band(torso, y - 0.007, y + 0.007, 3).map((v) => new THREE.Vector2(v.x * 1.03, v.y));
      for (const phi of [Math.PI / 2 - 0.42, -Math.PI / 2 - 0.42]) {
        this.add(chest, lathe(rib, 16, phi, 0.84), titanium, [0, 0, 0], TS);
      }
    }
    // Sternum accent, collar and shoulder bridges.
    this.add(chest, new THREE.BoxGeometry(0.006, 0.18, 0.008), accents[1], [0, 0.09, 0.142]);
    this.add(chest, new THREE.TorusGeometry(0.07, 0.01, 12, 40), titanium, [0, 0.275, 0], [1, 1, 0.9], [Math.PI / 2, 0, 0]);
    this.add(chest, new THREE.TorusGeometry(0.078, 0.0022, 8, 48), accents[1], [0, 0.268, 0], [1, 1, 0.88], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      this.add(chest, new THREE.CylinderGeometry(0.016, 0.022, 0.2, 16), titanium, [s * 0.15, 0.228, -0.01], undefined, [0, 0, Math.PI / 2 + s * 0.22]);
    }

    /* ---------- neck & head ---------- */
    const neck = this.pivot("neck", chest, [0, 0.285, 0]);
    this.add(neck, new THREE.CylinderGeometry(0.036, 0.046, 0.1, 24), frame, [0, 0.045, 0]);
    this.add(neck, new THREE.TorusGeometry(0.041, 0.006, 10, 32), titanium, [0, 0.03, 0], undefined, [Math.PI / 2, 0, 0]);
    this.add(neck, new THREE.TorusGeometry(0.039, 0.006, 10, 32), titanium, [0, 0.066, 0], undefined, [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      // Exposed actuators either side of the neck.
      this.add(neck, new THREE.CylinderGeometry(0.007, 0.007, 0.11, 10), titanium, [s * 0.038, 0.05, 0.022], undefined, [0.2, 0, s * 0.18]);
    }
    const head = this.pivot("head", neck, [0, 0.155, 0.006]);
    const skull = new THREE.Group();
    skull.scale.setScalar(0.93);
    head.add(skull);
    const helmet = smooth([
      [0, -0.125],
      [0.05, -0.122],
      [0.08, -0.105],
      [0.1, -0.075],
      [0.111, -0.035],
      [0.115, 0.005],
      [0.113, 0.045],
      [0.104, 0.082],
      [0.084, 0.112],
      [0.055, 0.132],
      [0.022, 0.141],
      [0, 0.143],
    ], 64);
    const HS: V3 = [0.9, 1, 1.07];
    this.add(skull, lathe(helmet, 64), shell, [0, 0, 0], HS);
    // Faceless visor: one sweep of black glass, proud of the satin shell.
    this.add(skull, lathe(band(helmet, -0.07, 0.068, 16), 64, -1.2, 2.4), visor, [0, 0, 0], [HS[0] * 1.014, 1, HS[2] * 1.016]);
    this.add(skull, lathe(band(helmet, -0.118, -0.082), 48, -0.8, 1.6), chrome, [0, 0, 0], [HS[0] * 1.012, 1, HS[2] * 1.012]);
    for (const s of [-1, 1]) {
      this.add(skull, new THREE.CylinderGeometry(0.03, 0.033, 0.026, 32), titanium, [s * 0.1, -0.005, -0.012], undefined, [0, 0, Math.PI / 2]);
      this.add(skull, new THREE.TorusGeometry(0.019, 0.0022, 8, 32), accents[0], [s * 0.114, -0.005, -0.012], undefined, [0, Math.PI / 2, 0]);
    }
    this.add(skull, new THREE.TorusGeometry(0.128, 0.0035, 6, 48, Math.PI * 0.7), titanium, [0, 0.005, -0.004], [1, 1.06, 1], [0, Math.PI / 2, Math.PI * 0.15]);

    /* ---------- arms ---------- */
    for (const [side, s] of [["R", -1], ["L", 1]] as const) {
      const sh = this.pivot(`sh${side}`, chest, [s * 0.272, 0.2, 0]);
      this.add(sh, sphere(0.056), titanium);
      const pauldron = new THREE.Group();
      pauldron.position.set(s * 0.01, 0.014, 0);
      pauldron.rotation.set(0, 0, -s * 0.4);
      sh.add(pauldron);
      this.add(pauldron, new THREE.SphereGeometry(0.098, 48, 16, 0, TAU, 0, Math.PI * 0.42), chrome, [0, 0, 0], [1.1, 0.7, 1.22]);
      this.add(pauldron, new THREE.SphereGeometry(0.1, 48, 6, 0, TAU, Math.PI * 0.4, Math.PI * 0.09), frame, [0, -0.006, 0], [1.1, 0.78, 1.22]);
      this.add(sh, limb(0.27, 0.04, 0.034, 0.004), frame, [0, -0.02, 0]);
      this.add(sh, shellOf(0.27, 0.057, 0.044, 0.012, -s * Math.PI * 0.5, 1.0, 0.12, 0.86), chrome, [0, -0.02, 0]);
      const el = this.pivot(`el${side}`, sh, [0, -0.3, 0]);
      this.add(el, sphere(0.041), titanium);
      this.add(el, new THREE.SphereGeometry(0.046, 24, 12, 0, TAU, 0, Math.PI * 0.5), chrome, [0, 0.004, -0.012], [1, 1, 0.8], [-Math.PI / 2, 0, 0]);
      this.add(el, limb(0.25, 0.036, 0.027, 0.005), frame);
      this.add(el, shellOf(0.25, 0.055, 0.036, 0.014, -s * Math.PI * 0.5, 1.0, 0.05, 0.8), chrome);
      this.add(el, new THREE.TorusGeometry(0.034, 0.0018, 8, 40), accents[2], [0, -0.228, 0], undefined, [Math.PI / 2, 0, 0]);
      this.add(el, new THREE.BoxGeometry(0.0035, 0.11, 0.0035), accents[2], [s * 0.056, -0.1, 0.004], undefined, [0, 0, s * 0.09]);
      const wr = this.pivot(`wr${side}`, el, [0, -0.255, 0]);
      this.buildHand(wr, side, s);
      if (side === "R") {
        // Palm faces local +z; the display floats above it, never gripped,
        // so no finger ever crosses in front of the (DOM) display.
        this.displayAnchor.position.set(0.0, -0.07, 0.19);
        wr.add(this.displayAnchor);
      }
    }
  }

  private buildHand(wr: THREE.Object3D, side: "R" | "L", s: number) {
    const { chrome, titanium, frame } = this.m;
    this.add(wr, sphere(0.028), titanium);
    this.add(wr, new RoundedBoxGeometry(0.078, 0.088, 0.03, 3, 0.011), chrome, [0, -0.05, 0]);
    this.add(wr, new RoundedBoxGeometry(0.07, 0.07, 0.012, 2, 0.005), frame, [0, -0.05, -0.016]);
    this.add(wr, new THREE.CylinderGeometry(0.009, 0.009, 0.074, 12), titanium, [0, -0.094, 0], undefined, [0, 0, Math.PI / 2]);
    const xs = [0.027, 0.009, -0.009, -0.027].map((x) => x * -s);
    const lens = [1, 1.08, 1, 0.8];
    const fingers: THREE.Object3D[][] = [];
    xs.forEach((x, i) => {
      const segs: THREE.Object3D[] = [];
      let parent: THREE.Object3D = wr;
      let y = -0.095;
      [0.034, 0.025, 0.02].forEach((len, k) => {
        const l = len * lens[i];
        const p = new THREE.Object3D();
        p.position.set(k === 0 ? x : 0, y, 0);
        parent.add(p);
        this.add(p, sphere(0.0078, 12, 8), titanium);
        this.add(p, limb(l - 0.006, 0.0082 - k * 0.0005, 0.0072 - k * 0.0005), chrome, [0, -0.003, 0]);
        segs.push(p);
        parent = p;
        y = -l;
      });
      fingers.push(segs);
    });
    this.fingers[side] = fingers;
    const t0 = new THREE.Object3D();
    t0.position.set(-s * 0.036, -0.03, 0.012);
    t0.rotation.set(0.2, 0, -s * 0.75);
    wr.add(t0);
    this.add(t0, sphere(0.011, 12, 8), titanium);
    this.add(t0, limb(0.03, 0.0095, 0.0085), chrome);
    const t1 = new THREE.Object3D();
    t1.position.set(0, -0.034, 0);
    t0.add(t1);
    this.add(t1, sphere(0.0082, 12, 8), titanium);
    this.add(t1, limb(0.022, 0.0085, 0.0075), chrome);
    this.thumbs[side] = [t0, t1];
  }

  /* ---------- pose blending ---------- */

  /** HOLD → OFFER by `activate`, → GREET by `greet`, → SUMMON by `summon`. */
  private greet = 0;
  private summon = 0;
  private setRot(name: keyof Pose, a: V3, b: V3, t: number, add: V3 = [0, 0, 0]) {
    const o = this.j[name];
    const G = GREET[name] as V3;
    const S = SUMMON[name] as V3;
    const v = (i: number) => {
      let x = a[i] + (b[i] - a[i]) * t;
      x += (G[i] - x) * this.greet;
      x += (S[i] - x) * this.summon;
      return x + add[i];
    };
    o.rotation.set(v(0), v(1), v(2));
  }

  private curl(side: "R" | "L", c: number) {
    this.fingers[side].forEach((segs, i) => {
      const spread = (i - 1.5) * 0.06 * (side === "R" ? 1 : -1);
      segs.forEach((p, k) => {
        p.rotation.x = -c * [0.9, 1.15, 0.85][k] * (1 + i * 0.06);
        if (k === 0) p.rotation.z = spread * (1 - c);
      });
    });
    const [t0, t1] = this.thumbs[side];
    t0.rotation.x = 0.2 - c * 0.5;
    t1.rotation.x = -c * 0.7;
  }

  /* ---------- interaction ---------- */

  private lookTarget = new THREE.Vector3();
  private aimTarget = new THREE.Vector3();
  private lookW = 0;
  private aimW = 0;
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private reactAt = -10;
  private reactKind = 0;
  private reactCount = 0;
  private scanRing?: THREE.Mesh;
  private now = 0;

  /** Head turns toward a world point (weight 0..1). */
  setLook(target: THREE.Vector3 | null, w: number) {
    if (target && !Number.isFinite(target.x + target.y + target.z)) target = null;
    if (target) this.lookTarget.copy(target);
    this.lookW = target ? w : 0;
  }

  /** Free (left) arm points at a world point (weight 0..1). */
  setAim(target: THREE.Vector3 | null, w: number) {
    if (target && !Number.isFinite(target.x + target.y + target.z)) target = null;
    if (target) this.aimTarget.copy(target);
    this.aimW = target ? w : 0;
  }

  /** Clicked: a scan ring sweeps the body, then a wave or a nod. */
  react() {
    if (this.now - this.reactAt < 1.6) return;
    this.reactAt = this.now;
    this.reactKind = this.reactCount++ % 2;
  }

  private applyLook() {
    if (this.lookW <= 0.001) return;
    const head = this.j.head;
    const parent = head.parent!;
    parent.updateWorldMatrix(true, false);
    const local = parent.worldToLocal(this.v1.copy(this.lookTarget)).sub(head.position);
    const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.9, 0.9);
    const pitch = THREE.MathUtils.clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.5, 0.45);
    head.rotation.y += (yaw - head.rotation.y) * this.lookW;
    head.rotation.x += (pitch - head.rotation.x) * this.lookW;
  }

  private applyAim() {
    if (this.aimW <= 0.001) return;
    const sh = this.j.shL;
    const chest = sh.parent!;
    chest.updateWorldMatrix(true, false);
    const d = chest.worldToLocal(this.v2.copy(this.aimTarget)).sub(sh.position).normalize();
    // Rotate the hanging arm (-y) onto d with an X·Z Euler (XYZ order applies Z first).
    const tz = Math.asin(THREE.MathUtils.clamp(d.x, -1, 1));
    const tx = Math.atan2(-d.z, -d.y);
    const w = this.aimW;
    sh.rotation.x += (tx - sh.rotation.x) * w;
    sh.rotation.y += (0 - sh.rotation.y) * w;
    sh.rotation.z += (tz - sh.rotation.z) * w;
    this.j.elL.rotation.x += (-0.12 - this.j.elL.rotation.x) * w;
    this.j.wrL.rotation.y += (0 - this.j.wrL.rotation.y) * w;
  }

  /** Reaction overlays, layered on top of the pose. Returns accent flicker. */
  private applyReaction(t: number) {
    const rt = t - this.reactAt;
    const ring = this.ensureRing();
    if (rt < 0 || rt > 2.2) {
      ring.visible = false;
      return 0;
    }
    // Scan ring: head to toe in 0.9s.
    const sp = Math.min(1, rt / 0.9);
    ring.visible = sp < 1;
    ring.position.y = 1.98 - sp * 1.95;
    const r = 0.3 + 0.1 * Math.sin(Math.PI * sp);
    ring.scale.set(r / 0.4, r / 0.4, r / 0.4);
    (ring.material as THREE.MeshBasicMaterial).opacity = Math.sin(Math.PI * sp);
    const env = Math.sin(Math.PI * Math.min(1, rt / 2.0));
    if (this.reactKind === 0) {
      // Wave with the free left arm.
      const shL = this.j.shL;
      shL.rotation.z += (2.45 - shL.rotation.z) * env;
      shL.rotation.x += (-0.25 - shL.rotation.x) * env;
      this.j.elL.rotation.x += (-0.5 - this.j.elL.rotation.x) * env;
      this.j.elL.rotation.z = Math.sin(rt * 11) * 0.35 * env;
      this.curl("L", 0.1 + 0.4 * (1 - env));
    } else {
      // Two nods.
      this.j.head.rotation.x += Math.sin(Math.min(1, rt / 1.2) * Math.PI * 4) * 0.22 * env;
    }
    return sp < 1 ? 0.6 * Math.abs(Math.sin(rt * 40)) : 0;
  }

  private ensureRing() {
    if (!this.scanRing) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1, 0.45, 0.2).multiplyScalar(2),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });
      this.scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.004, 6, 96), mat);
      this.scanRing.rotation.x = Math.PI / 2;
      this.scanRing.scale.z = 1;
      this.scanRing.visible = false;
      this.root.add(this.scanRing);
    }
    return this.scanRing;
  }

  /** Called every frame. `t` = seconds, `still` disables idle motion. */
  update(t: number, dt: number, m: typeof Motion, still: boolean) {
    this.now = t;
    const a = m.activate;
    this.greet = m.greet;
    this.summon = m.summon;
    this.root.visible = m.robotVis > 0.01;
    const k = still ? 0 : 1;
    // Mechanical breathing: chest and shoulders lift on a slow cycle.
    const br = Math.sin(t * 1.15) * k;
    // Occasional small head re-targets, eased in like a servo.
    if (!still && Math.floor(t / 3.4) !== this.headTick) {
      this.headTick = Math.floor(t / 3.4);
      this.headTickTarget = Math.sin(this.headTick * 12.9898) * 0.05;
    }
    const tickNow = this.j.head.userData.tick ?? 0;
    const tick = tickNow + (this.headTickTarget - tickNow) * Math.min(1, dt * 5);
    this.j.head.userData.tick = tick;

    const c = m.catch;
    // Charging: a fine mechanical tremor while the stars pour in.
    const tremor = m.charge * Math.sin(t * 47) * 0.01 * k;
    this.setRot("hips", HOLD.hips, OFFER.hips, a, [0, 0, Math.sin(t * 0.6) * 0.008 * k]);
    this.setRot("chest", HOLD.chest, OFFER.chest, a, [br * 0.012 + tremor, 0, 0]);
    this.j.chest.position.y = 0.2 + br * 0.003;
    this.setRot("neck", HOLD.neck, OFFER.neck, a);
    this.setRot("head", HOLD.head, OFFER.head, a, [
      (Math.sin(t * 0.53) * 0.02 + c * 0.06) * k,
      (Math.sin(t * 0.37) * 0.035 + tick * (1 - a) * (1 - this.lookW)) * k,
      Math.sin(t * 0.29) * 0.012 * k,
    ]);
    this.setRot("shR", HOLD.shR, OFFER.shR, a, [-br * 0.01 - c * 0.08 + tremor, 0, 0]);
    this.setRot("elR", HOLD.elR, OFFER.elR, a, [c * 0.16, 0, 0]);
    this.setRot("wrR", HOLD.wrR, OFFER.wrR, a, [Math.sin(t * 0.8) * 0.02 * k - c * 0.1, 0, 0]);
    this.setRot("shL", HOLD.shL, OFFER.shL, a, [br * 0.012, 0, 0]);
    this.setRot("elL", HOLD.elL, OFFER.elL, a);
    this.setRot("wrL", HOLD.wrL, OFFER.wrL, a);
    let curlR = HOLD.curlR + (OFFER.curlR - HOLD.curlR) * a + c * 0.18;
    curlR += (GREET.curlR - curlR) * m.greet;
    curlR += (SUMMON.curlR - curlR) * m.summon;
    this.curl("R", curlR);
    this.curl("L", HOLD.curlL);
    // Contrapposto: weight on the left leg.
    this.j.hipL.rotation.set(0.02, 0, -0.02);
    this.j.kneeL.rotation.set(0, 0, 0);
    this.j.hipR.rotation.set(-0.06, 0.08, 0.05);
    this.j.kneeR.rotation.set(0.12, 0, 0);
    this.j.ankleR.rotation.set(-0.06, -0.05, -0.04);
    this.j.ankleL.rotation.set(-0.02, 0, 0.02);

    this.applyAim();
    this.applyLook();
    this.flicker = still ? 0 : this.applyReaction(t);
  }

  private flicker = 0;

  /** Accent strips; `boost` (0..1) overdrives them while charging. */
  setAccents(levels: number[], boost = 0) {
    const f = 1 + this.flicker;
    this.m.accents.forEach((mat, i) => {
      mat.color.setRGB(1, 0.388, 0.149).multiplyScalar((0.06 + levels[i] * 1.5) * f * (1 + boost * 3.5));
    });
    // The faceless visor glows from within when charged.
    const v = this.m.visor;
    v.emissive.setRGB(1, 0.38, 0.14);
    v.emissiveIntensity = boost * 1.6 + this.flicker * 0.3;
  }
}
