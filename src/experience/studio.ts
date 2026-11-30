import * as THREE from "three";
import type { Materials } from "./materials";

/**
 * The dark architectural studio: graphite floor fading into the CSS
 * background plate, a concrete plinth, monolith slabs for depth during the
 * camera dive, fake volumetric light shafts and slow dust.
 */
export class Studio {
  group = new THREE.Group();
  key: THREE.SpotLight;
  rimWarm: THREE.DirectionalLight;
  rimCool: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  private beams: THREE.ShaderMaterial[] = [];
  private dust: THREE.ShaderMaterial;

  constructor(m: Materials, opts: { lite: boolean; shadows: boolean }) {
    const g = this.group;

    // Floor: radial alpha so its far edge melts into the background plate.
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#15181d",
      roughness: 0.78,
      metalness: 0.15,
      roughnessMap: m.concrete.roughnessMap,
      alphaMap: radialTexture(),
      transparent: true,
      depthWrite: false,
      envMapIntensity: 0.3,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(-1.2, 0, -1);
    floor.receiveShadow = true;
    floor.renderOrder = -2;
    g.add(floor);

    // Contact shadow under the plinth.
    const contact = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2),
      new THREE.MeshBasicMaterial({ color: "#000000", alphaMap: radialTexture(0.0, 0.5), transparent: true, opacity: 0.85, depthWrite: false })
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.002;
    contact.renderOrder = -1;
    g.add(contact);

    // Plinth.
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.1), m.concrete);
    plinth.position.y = 0.04;
    plinth.receiveShadow = true;
    g.add(plinth);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.004, 0.004), m.accents[3]);
    edge.position.set(0, 0.078, 0.552);
    g.add(edge);

    // Monoliths — mostly seen on the dive, catching the rim light on their edges.
    const slabMat = new THREE.MeshStandardMaterial({
      color: "#1b1f25",
      roughness: 0.85,
      metalness: 0.1,
      roughnessMap: m.concrete.roughnessMap,
      envMapIntensity: 0.5,
    });
    // Kept outside the hero framing (the wordmark must read behind the robot);
    // they fill the background of the camera-dive view instead.
    const slabs: [number, number, number, number, number, number][] = [
      // x, z, w, h, d, rotY
      [-3.7, -0.7, 0.5, 6, 1.6, 0.9],
      [-5.6, -3.8, 0.6, 6.5, 2.0, 0.5],
      [-7.6, -1.0, 2.4, 7, 0.6, 1.2],
      [-4.6, 1.6, 0.45, 6, 1.2, 0.3],
      [-9.0, -5.0, 3.0, 8, 0.6, 0.7],
    ];
    for (const [x, z, w, h, d, ry] of slabs) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), slabMat);
      s.position.set(x, h / 2, z);
      s.rotation.y = ry;
      s.receiveShadow = true;
      g.add(s);
    }

    // Lights.
    this.hemi = new THREE.HemisphereLight("#2a3038", "#07080a", 0.45);
    g.add(this.hemi);
    this.key = new THREE.SpotLight("#e9eef6", 0, 14, 0.42, 0.85, 1.4);
    this.key.position.set(-2.4, 4.6, 3.6);
    this.key.target.position.set(0, 1.2, 0);
    if (opts.shadows) {
      this.key.castShadow = true;
      this.key.shadow.mapSize.set(1024, 1024);
      this.key.shadow.bias = -0.0004;
      this.key.shadow.normalBias = 0.02;
      this.key.shadow.camera.near = 2;
      this.key.shadow.camera.far = 10;
    }
    g.add(this.key, this.key.target);
    this.rimWarm = new THREE.DirectionalLight("#ff7a45", 0);
    this.rimWarm.position.set(3.2, 2.6, -3);
    this.rimCool = new THREE.DirectionalLight("#a9bdd8", 0);
    this.rimCool.position.set(-3.6, 3.2, -2.4);
    g.add(this.rimWarm, this.rimCool);

    // Light shafts.
    const beam = (w: number, h: number, pos: [number, number, number], rot: [number, number, number], k: number) => {
      const mat = beamMaterial(k);
      this.beams.push(mat);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      b.position.set(...pos);
      b.rotation.set(...rot);
      b.renderOrder = 5;
      g.add(b);
    };
    beam(1.3, 7, [-0.9, 3.3, -2.2], [0, 0.15, -0.3], 0.07);
    beam(2.4, 8, [-4.2, 3.4, -2.6], [0, 0.7, -0.22], 0.12);
    beam(1.2, 6, [1.9, 3.1, -2.6], [0, -0.3, 0.3], 0.06);

    // Dust motes.
    const n = opts.lite ? 140 : 420;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    let r = 11;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = -6 + rnd() * 8.5;
      pos[i * 3 + 1] = rnd() * 4;
      pos[i * 3 + 2] = -6 + rnd() * 10;
      seed[i] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
    this.dust = dustMaterial();
    const pts = new THREE.Points(geo, this.dust);
    pts.frustumCulled = false;
    pts.renderOrder = 6;
    g.add(pts);
  }

  update(t: number, reveal: number, pixelRatio: number) {
    this.key.intensity = 95 * reveal;
    this.rimWarm.intensity = 1.8 * reveal;
    this.rimCool.intensity = 1.6 * reveal;
    this.hemi.intensity = 0.15 + 0.3 * reveal;
    this.beams.forEach((b) => {
      b.uniforms.uTime.value = t;
      b.uniforms.uReveal.value = reveal;
    });
    this.dust.uniforms.uTime.value = t;
    this.dust.uniforms.uReveal.value = reveal;
    this.dust.uniforms.uPixel.value = pixelRatio;
  }
}

function radialTexture(inner = 0.12, outer = 0.48) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, inner * 256, 128, 128, outer * 256);
  grad.addColorStop(0, "#fff");
  grad.addColorStop(1, "#000");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/**
 * Additive glow on a transparent (premultiplied) canvas. Stock
 * AdditiveBlending writes alpha = 1 and turns every beam quad into an opaque
 * slab over the DOM wordmark; writing alpha = 0 leaves "rgb > alpha" pixels
 * that real GPU compositors discard. So each shader outputs
 * alpha = max(rgb) — a valid premultiplied pixel that composites like light.
 */
const glowBlend = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;

function beamMaterial(k: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...glowBlend,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 }, uK: { value: k } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime, uReveal, uK;
      void main() {
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        across = pow(clamp(across, 0.0, 1.0), 2.2);
        float along = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
        float flicker = 0.85 + 0.15 * sin(uTime * 0.7 + vUv.y * 6.0);
        vec3 col = vec3(0.86, 0.9, 0.96);
        vec3 glowC = col * across * along * flicker * uK * uReveal;
        gl_FragColor = vec4(glowC, clamp(max(glowC.r, max(glowC.g, glowC.b)), 0.0, 1.0));
      }
    `,
  });
}

function dustMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...glowBlend,
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 }, uPixel: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime, uPixel;
      varying float vA;
      varying float vWarm;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.03 + seed * 0.05), 4.0);
        p.x += sin(uTime * 0.17 + seed * 40.0) * 0.18;
        p.z += cos(uTime * 0.13 + seed * 23.0) * 0.14;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min((1.2 + seed * 2.4) * uPixel * (5.0 / -mv.z), 14.0 * uPixel);
        // Motes that drift right up to the lens would bloom into big squares: fade them out.
        vA = smoothstep(0.0, 0.5, p.y) * smoothstep(4.0, 3.2, p.y) * (0.25 + 0.75 * fract(seed * 7.31))
           * smoothstep(0.6, 1.6, -mv.z);
        vWarm = step(0.9, seed);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uReveal;
      varying float vA;
      varying float vWarm;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * uReveal * 0.55;
        vec3 col = mix(vec3(0.8, 0.85, 0.92), vec3(1.0, 0.45, 0.2), vWarm);
        vec3 glowC = col * a;
        gl_FragColor = vec4(glowC, clamp(max(glowC.r, max(glowC.g, glowC.b)), 0.0, 1.0));
      }
    `,
  });
}
