import * as THREE from "three";
import type { Project } from "@/data/projects";

/**
 * The finale, all GPU-side:
 *  1. the landed display shatters into particles coloured from its screenshot;
 *  2. star by star (driven by `tour`), each project's particles fly in with
 *     their own signature path — comet, vortex, fountain, supernova, orbit,
 *     helix, pixel grid, lightning, rising rain, meteor shower — and ignite
 *     with a flash and a shockwave; links draw out from each new star;
 *  3. `absorb` streams every star into the robot's palm;
 *  4. `write` fires them from the palm along a laser into "LET'S BUILD".
 * Hologram beams (palm → contact cards) and fireworks live here too.
 */

export const STAR_CENTER = new THREE.Vector3(-2.2, 2.5, -6.8);
export const TEXT_CENTER = new THREE.Vector3(0.0, 2.45, -5.5);

/**
 * Additive glow on a transparent (premultiplied) canvas: shaders output
 * alpha = max(rgb), which composites like light and stays a valid
 * premultiplied pixel (real GPU compositors drop rgb > alpha).
 */
export const glowBlend = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;
const GLOW_OUT = /* glsl */ `gl_FragColor = vec4(glowC, clamp(max(glowC.r, max(glowC.g, glowC.b)), 0.0, 1.0));`;

export type FinaleMotion = {
  explode: number;
  tour: number;
  absorb: number;
  write: number;
  particles: number;
  burst: number;
  emit: number;
  hover: number;
  hoverCard: number;
};

export class Finale {
  group = new THREE.Group();
  stars: THREE.Vector3[] = [];
  links: [number, number][] = [];
  private n: number;
  private count: number;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private starMat: THREE.ShaderMaterial;
  private ringMat: THREE.ShaderMaterial;
  private lineMat: THREE.ShaderMaterial;
  private colorAttr: THREE.BufferAttribute;
  private textAttr: THREE.BufferAttribute;
  private orderAttr: THREE.BufferAttribute;
  private textBox = { x0: -3, x1: 3, y0: 2, y1: 3 };
  private lines = 1;
  private laser: THREE.Mesh;
  private laserTip: THREE.Points;
  private burstRing: THREE.Points;
  private beams: HoloBeams;
  readonly fireworks: Fireworks;

  constructor(projects: Project[], opts: { lite: boolean }) {
    this.n = opts.lite ? 3200 : 7200;
    const count = (this.count = projects.length);

    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + 0.6;
      const r = 0.9 + 2.5 * Math.sqrt((i + 0.5) / count);
      this.stars.push(
        new THREE.Vector3(
          STAR_CENTER.x + Math.cos(a) * r * 1.25,
          STAR_CENTER.y + Math.sin(a) * r * 0.62,
          STAR_CENTER.z + Math.sin(a * 1.7) * 1.1
        )
      );
    }
    for (let i = 0; i < count; i++)
      for (let j = i + 1; j < count; j++)
        if (projects[i].technologies.some((t) => projects[j].technologies.includes(t))) this.links.push([i, j]);

    /* ---------- particles ---------- */
    const n = this.n;
    const rect = new Float32Array(n * 2);
    const cloud = new Float32Array(n * 3);
    const star = new Float32Array(n * 3);
    const color = new Float32Array(n * 3).fill(0.85);
    const seed = new Float32Array(n);
    const palm = new Float32Array(n);
    const idx = new Float32Array(n);
    let s = 1234567;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    for (let i = 0; i < n; i++) {
      rect[i * 2] = rnd() - 0.5;
      rect[i * 2 + 1] = rnd() - 0.5;
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(2 * rnd() - 1);
      const d = 1.2 + rnd() * 3.2;
      cloud[i * 3] = Math.sin(ph) * Math.cos(th) * d * 1.4;
      cloud[i * 3 + 1] = Math.cos(ph) * d * 0.8;
      cloud[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * d - 1.5;
      const k = i % count;
      idx[i] = k;
      const c = this.stars[k];
      const halo = rnd() < 0.82 ? 0.16 : 0.7;
      star[i * 3] = c.x + gauss() * halo;
      star[i * 3 + 1] = c.y + gauss() * halo;
      star[i * 3 + 2] = c.z + gauss() * halo;
      seed[i] = rnd();
      palm[i] = rnd() < 0.012 ? 1 : 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("aRect", new THREE.BufferAttribute(rect, 2));
    geo.setAttribute("aCloud", new THREE.BufferAttribute(cloud, 3));
    geo.setAttribute("aStar", new THREE.BufferAttribute(star, 3));
    this.textAttr = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    geo.setAttribute("aText", this.textAttr);
    this.orderAttr = new THREE.BufferAttribute(new Float32Array(n), 1);
    geo.setAttribute("aOrder", this.orderAttr);
    this.colorAttr = new THREE.BufferAttribute(color, 3);
    geo.setAttribute("aColor", this.colorAttr);
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    geo.setAttribute("aPalm", new THREE.BufferAttribute(palm, 1));
    geo.setAttribute("aIdx", new THREE.BufferAttribute(idx, 1));
    this.geo = geo;

    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      defines: { STARS: count },
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: 1 },
        uRectC: { value: new THREE.Vector3() },
        uRectR: { value: new THREE.Vector3() },
        uRectU: { value: new THREE.Vector3() },
        uCam: { value: new THREE.Vector3() },
        uPalm: { value: new THREE.Vector3() },
        uStarPos: { value: this.stars.map((v) => v.clone()) },
        uExplode: { value: 0 },
        uTour: { value: 0 },
        uAbsorb: { value: 0 },
        uWrite: { value: 0 },
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aRect;
        attribute vec3 aCloud, aStar, aText, aColor;
        attribute float aSeed, aPalm, aIdx, aOrder;
        uniform float uTime, uPixel, uExplode, uTour, uAbsorb, uWrite;
        uniform vec3 uRectC, uRectR, uRectU, uPalm, uCam;
        uniform vec3 uStarPos[STARS];
        varying vec3 vColor;
        varying float vA;

        float hash(float n) { return fract(sin(n) * 43758.5453); }
        vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
        vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
        float sstep(float t, float spread) {
          return smoothstep(0.0, 1.0, clamp(t * (1.0 + spread) - aSeed * spread, 0.0, 1.0));
        }
        vec3 bez(vec3 a, vec3 b, vec3 c, float t) { return mix(mix(a, b, t), mix(b, c, t), t); }

        void main() {
          int si = int(aIdx + 0.5);
          vec3 C = uStarPos[si];
          vec3 to = aStar;

          // 1. shatter: display pixels -> cloud
          vec3 p0 = uRectC + uRectR * aRect.x + uRectU * aRect.y;
          float e = sstep(uExplode, 0.5);
          vec3 base = mix(p0, p0 + aCloud, e);
          base += vec3(sin(uTime * 0.7 + aSeed * 31.0), cos(uTime * 0.6 + aSeed * 17.0), sin(uTime * 0.5 + aSeed * 7.0)) * 0.22 * e;

          // 2. this star's moment in the tour, with its own entrance
          float pr = clamp((uTour - aIdx + 0.35) / 1.25, 0.0, 1.0);
          float k = clamp(pr * 1.7 - aSeed * 0.7, 0.0, 1.0);
          float ke = k * k * (3.0 - 2.0 * k);
          float style = mod(aIdx, 10.0);
          vec3 sp;
          float vis = 1.0;
          if (style < 0.5) {
            // comet: a long arcing tail
            float q = 1.0 - pow(1.0 - k, 2.4);
            sp = bez(base, to + vec3(3.8, 2.6, 2.4), to, q);
          } else if (style < 1.5) {
            // vortex: spiral in, tightening
            float r = 1.0 - ke;
            sp = C + rotY((base - C) * r * r, r * 10.0) + (to - C) * ke;
          } else if (style < 2.5) {
            // fountain: thrown up from below the star, arcing down onto it
            float ang2 = aSeed * 6.2832;
            vec3 st = to + vec3(cos(ang2) * 1.6, -2.2, sin(ang2) * 0.8);
            vec3 apex = mix(st, to, 0.5) + vec3(0.0, 2.6 + hash(aSeed * 7.1) * 1.2, 0.0);
            sp = bez(st, apex, to, 1.0 - pow(1.0 - k, 2.0));
            vis = smoothstep(0.0, 0.08, k);
          } else if (style < 3.5) {
            // supernova: swell outward, then collapse
            sp = to + (base - to) * (1.0 - ke) * (1.0 + 2.2 * sin(3.14159 * ke));
          } else if (style < 4.5) {
            // orbit: thrown onto tilted rings that shrink onto the star
            float ang = aSeed * 6.2832 + uTime * 0.6 + ke * 9.0;
            vec3 ring = vec3(cos(ang), 0.0, sin(ang)) * mix(2.4, 0.05, ke);
            ring = rotX(ring, step(0.5, hash(aSeed * 3.3)) * 1.1 - 0.55);
            sp = mix(mix(base, C + ring, smoothstep(0.0, 0.3, k)), to, smoothstep(0.65, 1.0, k));
          } else if (style < 5.5) {
            // helix: two strands spiralling down onto the star
            float a2 = aSeed * 20.0 + ke * 16.0 + step(0.5, hash(aSeed * 5.7)) * 3.14159;
            float r2 = 0.6 * (1.0 - ke) + 0.05;
            vec3 st = C + vec3(cos(a2) * r2, (1.0 - ke) * 5.5, sin(a2) * r2);
            sp = mix(st, to, smoothstep(0.75, 1.0, k));
            vis = smoothstep(0.0, 0.08, k);
          } else if (style < 6.5) {
            // pixel grid: snaps to a coarse voxel lattice that refines
            vec3 lin = mix(base, to, ke);
            float g = 0.45 * (1.0 - ke) + 0.001;
            sp = mix(floor(lin / g + 0.5) * g, to, smoothstep(0.85, 1.0, k));
          } else if (style < 7.5) {
            // lightning: jagged jumps that settle
            float seg = floor(k * 7.0);
            vec3 jit = vec3(hash(seg + aIdx * 3.1 + aSeed), hash(seg * 1.7 + aIdx), hash(seg * 2.3 + aIdx * 5.0)) - 0.5;
            sp = mix(base, to, ke) + jit * 1.4 * (1.0 - ke);
          } else if (style < 8.5) {
            // rising rain from below
            vec3 st = to + vec3((hash(aSeed * 13.0) - 0.5) * 3.0, -5.5 - aSeed * 3.0, (hash(aSeed * 17.0) - 0.5) * 2.0);
            sp = mix(st, to, 1.0 - pow(1.0 - k, 3.0));
            vis = smoothstep(0.0, 0.08, k);
          } else {
            // meteor shower from the upper right
            vec3 st = to + vec3(7.0, 5.0, -3.0) * (0.6 + aSeed);
            sp = mix(st, to, 1.0 - pow(1.0 - k, 5.0));
            vis = smoothstep(0.0, 0.08, k);
          }
          vec3 p = k > 0.0 ? sp : base;
          if (k <= 0.0) vis = 1.0;
          p += vec3(sin(uTime * 1.3 + aSeed * 50.0), cos(uTime * 1.1 + aSeed * 23.0), 0.0) * 0.025 * ke;

          // 3. absorb: stars stream, one after another, into the palm
          float ka = clamp(uAbsorb * 1.9 - (aIdx / float(STARS)) * 0.7 - aSeed * 0.2, 0.0, 1.0);
          float kae = ka * ka;
          vec3 mid = mix(p, uPalm, 0.5) + vec3(0.0, 1.4, 0.8) * (0.5 + aSeed);
          float ang = uTime * (2.0 + aSeed * 3.0) + aSeed * 40.0;
          vec3 ball = uPalm + vec3(cos(ang), sin(ang * 1.3) * 0.7, sin(ang)) * (0.03 + 0.07 * aSeed);
          p = mix(p, bez(p, mid, ball, kae), step(0.0001, ka));

          // 4. write: fired from the palm along the laser into the letters
          float kw = clamp((uWrite * 1.12 - aOrder) / 0.1, 0.0, 1.0) * (1.0 - aPalm);
          float kwe = 1.0 - pow(1.0 - kw, 3.0);
          p = mix(p, aText, kwe);

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          float size = mix(2.6, 2.0, e);
          size = mix(size, mix(1.6, 2.8, step(0.9, aSeed)), ke);
          float persp = min(size * uPixel * (2.4 / -mv.z) * 1.6, 9.0 * uPixel) + 0.6 * uPixel;
          float fixedPx = mix(2.3 + aSeed * 1.8, 3.0, aPalm) * uPixel;
          gl_PointSize = mix(mix(persp, fixedPx * 0.9, kae), fixedPx, kwe);

          vec3 hot = mix(vec3(0.95, 0.96, 1.0), vec3(1.0, 0.42, 0.18), step(0.8, fract(aSeed * 13.7)));
          vColor = mix(aColor * 1.15, hot, smoothstep(0.0, 0.6, e + ke));
          vColor = mix(vColor, vec3(1.0, 0.55, 0.25) * 1.4, kae * (1.0 - kwe));
          float flash = exp(-pow((pr - 0.9) * 8.0, 2.0)) * (1.0 - ka);
          float tw = 0.75 + 0.25 * sin(uTime * (1.5 + aSeed * 3.0) + aSeed * 50.0);
          vA = vis * mix(1.0, tw, ke) * (1.0 + flash * 1.5) * (1.0 + kwe * 0.35);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        varying vec3 vColor;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vA * uAlpha;
          vec3 glowC = vColor * a;
          ${GLOW_OUT}
        }
      `,
    });
    const pts = new THREE.Points(geo, this.mat);
    pts.frustumCulled = false;
    pts.renderOrder = 10;
    this.group.add(pts);

    /* ---------- star cores + shockwave rings ---------- */
    const sg = new THREE.BufferGeometry();
    sg.setFromPoints(this.stars);
    sg.setAttribute("aIndex", new THREE.BufferAttribute(new Float32Array(this.stars.map((_, i) => i)), 1));
    this.starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      defines: { STARS: count },
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: 1 },
        uTour: { value: 0 },
        uAbsorb: { value: 0 },
        uHover: { value: -1 },
      },
      vertexShader: /* glsl */ `
        attribute float aIndex;
        uniform float uTime, uPixel, uTour, uAbsorb, uHover;
        varying float vHot;
        varying float vShow;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float pr = clamp((uTour - aIndex + 0.35) / 1.25, 0.0, 1.0);
          float ka = clamp(uAbsorb * 1.9 - (aIndex / float(STARS)) * 0.7, 0.0, 1.0);
          float flash = exp(-pow((pr - 0.92) * 9.0, 2.0)) * 1.6;
          vShow = smoothstep(0.78, 0.95, pr) * (1.0 - smoothstep(0.0, 0.5, ka)) + flash * (1.0 - ka);
          vHot = 1.0 - step(0.5, abs(aIndex - uHover));
          float pulse = 1.0 + 0.12 * sin(uTime * 1.6 + aIndex * 2.1);
          gl_PointSize = (46.0 + vHot * 30.0 + flash * 60.0) * pulse * uPixel * (9.0 / -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vHot;
        varying float vShow;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float core = smoothstep(0.08, 0.0, d);
          float glow = pow(smoothstep(0.5, 0.0, d), 3.0) * 0.55;
          float flare = (smoothstep(0.02, 0.0, abs(c.x)) + smoothstep(0.02, 0.0, abs(c.y))) * smoothstep(0.5, 0.1, d) * 0.35;
          vec3 col = vec3(1.0, 0.97, 0.92) * core + mix(vec3(1.0, 0.45, 0.2), vec3(1.0, 0.6, 0.35), vHot) * (glow + flare);
          vec3 glowC = col * vShow * (1.0 + vHot * 0.6);
          ${GLOW_OUT}
        }
      `,
    });
    const cores = new THREE.Points(sg, this.starMat);
    cores.frustumCulled = false;
    cores.renderOrder = 11;
    this.group.add(cores);

    this.ringMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      uniforms: { uPixel: { value: 1 }, uTour: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aIndex;
        uniform float uPixel, uTour;
        varying float vT;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vT = clamp((uTour - aIndex - 0.75) / 0.7, 0.0, 1.0);
          gl_PointSize = (vT > 0.0 && vT < 1.0) ? min((40.0 + 520.0 * vT) * uPixel * (9.0 / -mv.z), 2048.0) : 0.0;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vT;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float ring = smoothstep(0.03, 0.0, abs(d - 0.46)) + smoothstep(0.12, 0.0, abs(d - 0.44)) * 0.25;
          vec3 glowC = vec3(1.0, 0.55, 0.3) * ring * (1.0 - vT) * 0.9;
          ${GLOW_OUT}
        }
      `,
    });
    const rings = new THREE.Points(sg, this.ringMat);
    rings.frustumCulled = false;
    rings.renderOrder = 11;
    this.group.add(rings);

    /* ---------- links: drawn out of each newly lit star ---------- */
    const lp: number[] = [];
    const from: number[] = [];
    const side: number[] = [];
    const order: number[] = [];
    this.links.forEach(([a, b]) => {
      const A = this.stars[b];
      const B = this.stars[a];
      lp.push(A.x, A.y, A.z, B.x, B.y, B.z);
      from.push(A.x, A.y, A.z, A.x, A.y, A.z);
      side.push(0, 1);
      order.push(b, b);
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
    lg.setAttribute("aFrom", new THREE.Float32BufferAttribute(from, 3));
    lg.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
    lg.setAttribute("aOrder", new THREE.Float32BufferAttribute(order, 1));
    this.lineMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      uniforms: { uTour: { value: 0 }, uAbsorb: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aFrom;
        attribute float aSide, aOrder;
        uniform float uTour;
        varying float vSide;
        void main() {
          float k = smoothstep(0.0, 1.0, clamp((uTour - aOrder - 0.65) / 0.6, 0.0, 1.0));
          vec3 p = mix(position, mix(aFrom, position, k), aSide);
          vSide = aSide;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAbsorb;
        varying float vSide;
        void main() {
          vec3 col = mix(vec3(1.0, 0.5, 0.25), vec3(0.75, 0.8, 0.88), vSide);
          vec3 glowC = col * 0.42 * (1.0 - smoothstep(0.0, 0.3, uAbsorb));
          ${GLOW_OUT}
        }
      `,
    });
    const lines = new THREE.LineSegments(lg, this.lineMat);
    lines.frustumCulled = false;
    lines.renderOrder = 9;
    this.group.add(lines);

    /* ---------- laser (palm → write head), palm shockwave ---------- */
    const laserMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime, uOn;
        varying vec2 vUv;
        void main() {
          float pulse = 0.75 + 0.25 * sin(vUv.y * 60.0 - uTime * 40.0);
          vec3 glowC = vec3(1.0, 0.6, 0.35) * 1.6 * pulse * uOn;
          ${GLOW_OUT}
        }
      `,
    });
    this.laser = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 8, 1, true), laserMat);
    this.laser.renderOrder = 12;
    this.laser.frustumCulled = false;
    this.laser.visible = false;
    this.group.add(this.laser);
    this.laserTip = glowSprite(120);
    this.group.add(this.laserTip);
    this.burstRing = ringSprite();
    this.group.add(this.burstRing);

    this.beams = new HoloBeams(4);
    this.group.add(this.beams.group);
    this.fireworks = new Fireworks(opts.lite ? 500 : 1100);
    this.group.add(this.fireworks.points);
  }

  /** Sample "LET'S BUILD" into the text targets, with a left→right write order. */
  setText(lines: string[], width: number, fontFamily: string, lift = 0) {
    const W = 1400;
    const H = lines.length > 1 ? 900 : 380;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const size = lines.length > 1 ? 400 : 330;
    g.font = `800 ${size}px ${fontFamily}`;
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    const k = Math.min(1, (W * 0.96) / widest);
    g.font = `800 ${Math.floor(size * k)}px ${fontFamily}`;
    lines.forEach((l, i) => g.fillText(l, W / 2, (H / (lines.length + 0.15)) * (i + 0.58)));
    const data = g.getImageData(0, 0, W, H).data;
    const pts: [number, number][] = [];
    for (let y = 0; y < H; y += 3)
      for (let x = 0; x < W; x += 3) if (data[(y * W + x) * 4 + 3] > 128) pts.push([x, y]);
    if (!pts.length) return;
    const scale = width / W;
    const arr = this.textAttr.array as Float32Array;
    const ord = this.orderAttr.array as Float32Array;
    let s = 99;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < this.n; i++) {
      const [x, y] = pts[Math.floor(rnd() * pts.length)];
      const wx = TEXT_CENTER.x + (x - W / 2) * scale + (rnd() - 0.5) * scale * 3;
      const wy = TEXT_CENTER.y + lift - (y - H / 2) * scale + (rnd() - 0.5) * scale * 3;
      arr[i * 3] = wx;
      arr[i * 3 + 1] = wy;
      arr[i * 3 + 2] = TEXT_CENTER.z + (rnd() - 0.5) * 0.08;
      // Write order: line by line, left to right.
      const li = lines.length > 1 ? Math.min(lines.length - 1, Math.floor((y / H) * lines.length)) : 0;
      ord[i] = (li + x / W) / lines.length;
      x0 = Math.min(x0, wx);
      x1 = Math.max(x1, wx);
      y0 = Math.min(y0, wy);
      y1 = Math.max(y1, wy);
    }
    this.textBox = { x0, x1, y0, y1 };
    this.lines = lines.length;
    this.textAttr.needsUpdate = true;
    this.orderAttr.needsUpdate = true;
  }

  /** Colour the shatter from the project's screenshot. */
  async setImage(src?: string) {
    const arr = this.colorAttr.array as Float32Array;
    const rect = this.geo.getAttribute("aRect").array as Float32Array;
    if (!src) return;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    try {
      await img.decode();
    } catch {
      return;
    }
    const w = 160;
    const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    for (let i = 0; i < this.n; i++) {
      const x = Math.min(w - 1, Math.floor((rect[i * 2] + 0.5) * w));
      const y = Math.min(h - 1, Math.floor((0.5 - rect[i * 2 + 1]) * h));
      const o = (y * w + x) * 4;
      arr[i * 3] = d[o] / 255;
      arr[i * 3 + 1] = d[o + 1] / 255;
      arr[i * 3 + 2] = d[o + 2] / 255;
    }
    this.colorAttr.needsUpdate = true;
  }

  setRect(center: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3) {
    this.mat.uniforms.uRectC.value.copy(center);
    this.mat.uniforms.uRectR.value.copy(right);
    this.mat.uniforms.uRectU.value.copy(up);
  }

  /** Label opacity for star i: appears as it ignites, leaves as it's absorbed. */
  starShown(i: number, tour: number, absorb: number) {
    const pr = Math.min(1, Math.max(0, (tour - i + 0.35) / 1.25));
    const ka = Math.min(1, Math.max(0, absorb * 1.9 - (i / this.count) * 0.7));
    return Math.min(1, Math.max(0, (pr - 0.85) / 0.15)) * (1 - Math.min(1, ka * 3));
  }

  private head = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  update(t: number, pixel: number, m: FinaleMotion, palm: THREE.Vector3, cam: THREE.Vector3, beamEnds: THREE.Vector3[]) {
    const u = this.mat.uniforms;
    u.uTime.value = t;
    u.uPixel.value = pixel;
    u.uExplode.value = m.explode;
    u.uTour.value = m.tour;
    u.uAbsorb.value = m.absorb;
    u.uWrite.value = m.write;
    u.uAlpha.value = m.particles;
    u.uPalm.value.copy(palm);
    u.uCam.value.copy(cam);
    const su = this.starMat.uniforms;
    su.uTime.value = t;
    su.uPixel.value = pixel;
    su.uTour.value = m.tour;
    su.uAbsorb.value = m.absorb;
    su.uHover.value = m.hover;
    this.ringMat.uniforms.uPixel.value = pixel;
    this.ringMat.uniforms.uTour.value = m.tour;
    this.lineMat.uniforms.uTour.value = m.tour;
    this.lineMat.uniforms.uAbsorb.value = m.absorb;
    const active = m.particles > 0.001;

    // Laser: palm → a write head sweeping the letters, jittering like a pen.
    const writing = active && m.write > 0.001 && m.write < 0.995;
    this.laser.visible = writing;
    this.laserTip.visible = writing;
    if (writing) {
      const b = this.textBox;
      const lineH = (b.y1 - b.y0) / this.lines;
      const w = Math.min(0.999, m.write * 1.12);
      const li = Math.min(this.lines - 1, Math.floor(w * this.lines));
      const fx = w * this.lines - li;
      this.head.set(b.x0 + (b.x1 - b.x0) * fx, b.y1 - lineH * (li + 0.5) + Math.sin(t * 53) * lineH * 0.42, TEXT_CENTER.z);
      const len = this.tmp.copy(this.head).sub(palm).length();
      this.laser.position.copy(palm).add(this.head).multiplyScalar(0.5);
      this.laser.scale.set(1, len, 1);
      this.laser.quaternion.setFromUnitVectors(this.up, this.tmp.normalize());
      const lu = (this.laser.material as THREE.ShaderMaterial).uniforms;
      lu.uTime.value = t;
      lu.uOn.value = Math.min(1, Math.sin(Math.PI * m.write) * 3);
      this.laserTip.position.copy(this.head);
      (this.laserTip.material as THREE.ShaderMaterial).uniforms.uPixel.value = pixel;
    }

    // Shockwave at the palm when the stars are absorbed.
    const br = this.burstRing.material as THREE.ShaderMaterial;
    this.burstRing.visible = m.burst > 0.001 && m.burst < 0.999;
    this.burstRing.position.copy(palm);
    br.uniforms.uT.value = m.burst;
    br.uniforms.uPixel.value = pixel;

    this.beams.update(t, palm, beamEnds, m.emit, m.hoverCard, pixel);
    this.fireworks.update(t, pixel);
  }
}

/* ---------- small helpers ---------- */

function glowSprite(size: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...glowBlend,
    uniforms: { uPixel: { value: 1 }, uSize: { value: size } },
    vertexShader: /* glsl */ `
      uniform float uPixel, uSize;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixel * (4.0 / -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      void main() {
        float d = length(gl_PointCoord - 0.5);
        vec3 glowC = vec3(1.0, 0.62, 0.38) * (pow(smoothstep(0.5, 0.0, d), 2.5) * 1.2 + smoothstep(0.06, 0.0, d));
        ${GLOW_OUT}
      }
    `,
  });
  const p = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]), mat);
  p.frustumCulled = false;
  p.renderOrder = 13;
  p.visible = false;
  return p;
}

function ringSprite() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...glowBlend,
    uniforms: { uT: { value: 0 }, uPixel: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uT, uPixel;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min((30.0 + 2600.0 * uT) * uPixel * (2.0 / -mv.z), 2048.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uT;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float ring = smoothstep(0.025, 0.0, abs(d - 0.47)) + smoothstep(0.15, 0.0, abs(d - 0.43)) * 0.35;
        float core = pow(smoothstep(0.5, 0.0, d), 4.0) * (1.0 - uT) * 1.5;
        vec3 glowC = vec3(1.0, 0.6, 0.35) * (ring + core) * (1.0 - uT);
        ${GLOW_OUT}
      }
    `,
  });
  const p = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]), mat);
  p.frustumCulled = false;
  p.renderOrder = 13;
  p.visible = false;
  return p;
}

/** Light beams + streaming data motes from the palm to each hologram card. */
class HoloBeams {
  group = new THREE.Group();
  private lines: THREE.LineSegments;
  private dots: THREE.Points;
  private k: number;
  constructor(k: number) {
    this.k = k;
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(k * 6), 3));
    lg.setAttribute("aCard", new THREE.BufferAttribute(new Float32Array(Array.from({ length: k * 2 }, (_, i) => Math.floor(i / 2))), 1));
    const lineMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      uniforms: { uEmit: { value: 0 }, uHover: { value: -1 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aCard;
        uniform float uHover;
        varying float vHot;
        varying float vCard;
        void main() {
          vHot = 1.0 - step(0.5, abs(aCard - uHover));
          vCard = aCard;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uEmit, uTime;
        varying float vHot;
        varying float vCard;
        void main() {
          float e = clamp(uEmit * 1.6 - vCard * 0.2, 0.0, 1.0);
          float flick = 0.8 + 0.2 * sin(uTime * 23.0 + vCard * 7.0);
          vec3 glowC = vec3(1.0, 0.5, 0.25) * (0.22 + vHot * 0.55) * e * flick;
          ${GLOW_OUT}
        }
      `,
    });
    this.lines = new THREE.LineSegments(lg, lineMat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 12;
    this.group.add(this.lines);

    const per = 24;
    const dg = new THREE.BufferGeometry();
    const card = new Float32Array(k * per);
    const off = new Float32Array(k * per);
    for (let i = 0; i < k * per; i++) {
      card[i] = Math.floor(i / per);
      off[i] = (i % per) / per;
    }
    dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(k * per * 3), 3));
    dg.setAttribute("aCard", new THREE.BufferAttribute(card, 1));
    dg.setAttribute("aOff", new THREE.BufferAttribute(off, 1));
    const dotMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      defines: { CARDS: k },
      uniforms: {
        uA: { value: new THREE.Vector3() },
        uB: { value: Array.from({ length: k }, () => new THREE.Vector3()) },
        uTime: { value: 0 },
        uEmit: { value: 0 },
        uHover: { value: -1 },
        uPixel: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute float aCard, aOff;
        uniform vec3 uA;
        uniform vec3 uB[CARDS];
        uniform float uTime, uEmit, uHover, uPixel;
        varying float vA;
        void main() {
          int ci = int(aCard + 0.5);
          float hot = 1.0 - step(0.5, abs(aCard - uHover));
          float f = fract(aOff + uTime * (0.35 + hot * 0.5));
          vec3 p = mix(uA, uB[ci], f);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (2.0 + hot * 1.5) * uPixel;
          float e = clamp(uEmit * 1.6 - aCard * 0.2, 0.0, 1.0);
          vA = sin(3.14159 * f) * e * (0.6 + hot * 0.8);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          vec3 glowC = vec3(1.0, 0.6, 0.35) * smoothstep(0.5, 0.0, d) * vA;
          ${GLOW_OUT}
        }
      `,
    });
    this.dots = new THREE.Points(dg, dotMat);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 12;
    this.group.add(this.dots);
  }

  update(t: number, palm: THREE.Vector3, ends: THREE.Vector3[], emit: number, hover: number, pixel: number) {
    this.group.visible = emit > 0.001 && ends.length >= this.k;
    if (!this.group.visible) return;
    const arr = this.lines.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < this.k; i++) {
      arr.setXYZ(i * 2, palm.x, palm.y, palm.z);
      arr.setXYZ(i * 2 + 1, ends[i].x, ends[i].y, ends[i].z);
    }
    arr.needsUpdate = true;
    const lm = this.lines.material as THREE.ShaderMaterial;
    lm.uniforms.uEmit.value = emit;
    lm.uniforms.uHover.value = hover;
    lm.uniforms.uTime.value = t;
    const dm = this.dots.material as THREE.ShaderMaterial;
    dm.uniforms.uA.value.copy(palm);
    ends.forEach((e, i) => dm.uniforms.uB.value[i]?.copy(e));
    dm.uniforms.uTime.value = t;
    dm.uniforms.uEmit.value = emit;
    dm.uniforms.uHover.value = hover;
    dm.uniforms.uPixel.value = pixel;
  }
}

/** A flare that rises from the palm and bursts into falling sparks. */
export class Fireworks {
  points: THREE.Points;
  private start = -100;
  private now = 0;
  private origin = new THREE.Vector3();
  constructor(n: number) {
    const dir = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    let s = 4242;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(2 * rnd() - 1);
      const sp = 0.6 + rnd() * 0.4;
      dir.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], i * 3);
      seed[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      ...glowBlend,
      uniforms: { uT: { value: -1 }, uO: { value: new THREE.Vector3() }, uPixel: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aDir;
        attribute float aSeed;
        uniform float uT, uPixel;
        uniform vec3 uO;
        varying vec3 vC;
        varying float vA;
        void main() {
          float rise = 0.55;
          vec3 apex = uO + vec3(0.0, 3.0, -1.2);
          vec3 p;
          if (uT < rise) {
            float k = uT / rise;
            p = mix(uO, apex, clamp((1.0 - pow(1.0 - k, 2.0)) - aSeed * 0.25 * (1.0 - k), 0.0, 1.0));
            vA = step(0.85, aSeed) * 1.2;
            vC = vec3(1.0, 0.7, 0.45);
          } else {
            float t = uT - rise;
            float drag = 1.0 - exp(-t * 2.2);
            p = apex + aDir * 3.2 * drag + vec3(0.0, -0.9, 0.0) * t * t;
            vA = (1.0 - smoothstep(0.6, 2.0 + aSeed * 0.6, t)) * (0.7 + 0.3 * sin(t * 30.0 + aSeed * 60.0));
            vC = mix(vec3(1.0, 0.42, 0.15), vec3(1.0, 0.92, 0.8), step(0.6, aSeed));
            vA *= 1.0 + 2.0 * exp(-t * 10.0);
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (uT < 0.0 || uT > 3.0) ? 0.0 : (2.0 + aSeed * 2.5) * uPixel * (5.0 / -mv.z) + 1.0;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          vec3 glowC = vC * smoothstep(0.5, 0.0, d) * vA;
          ${GLOW_OUT}
        }
      `,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 14;
    this.points.visible = false;
  }
  fire(origin: THREE.Vector3) {
    this.origin.copy(origin);
    this.start = this.now;
  }
  update(t: number, pixel: number) {
    this.now = t;
    const dt = t - this.start;
    this.points.visible = dt >= 0 && dt < 3;
    const u = (this.points.material as THREE.ShaderMaterial).uniforms;
    u.uT.value = dt;
    u.uO.value.copy(this.origin);
    u.uPixel.value = pixel;
  }
}
