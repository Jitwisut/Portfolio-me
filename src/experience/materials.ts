import * as THREE from "three";

export const PALETTE = {
  bg: new THREE.Color("#090B0F"),
  graphite: new THREE.Color("#242830"),
  titanium: new THREE.Color("#BFC7D1"),
  accent: new THREE.Color("#FF6326"),
  text: new THREE.Color("#F4F4F4"),
};

export function createMaterials() {
  // Black chrome: almost-black base, mirror-ish, clearcoat for the lacquer sheen.
  const chrome = new THREE.MeshPhysicalMaterial({
    color: "#0d0f12",
    metalness: 1,
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.4,
  });
  // Black titanium for the helmet shell: a touch rougher so it reads as metal, not glass.
  const shell = new THREE.MeshPhysicalMaterial({
    color: "#383d45",
    metalness: 1,
    roughness: 0.44,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.3,
  });
  // Brushed titanium for joints and frame.
  const titanium = new THREE.MeshPhysicalMaterial({
    color: "#7c838c",
    metalness: 1,
    roughness: 0.4,
    anisotropy: 0.75,
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 1,
  });
  // Dark under-structure between plates.
  const frame = new THREE.MeshStandardMaterial({
    color: "#30353d",
    metalness: 0.9,
    roughness: 0.48,
    envMapIntensity: 0.9,
  });
  // Faceless visor: black glass.
  const visor = new THREE.MeshPhysicalMaterial({
    color: "#010102",
    metalness: 0.2,
    roughness: 0.02,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.6,
  });
  // Four accent groups, switched on in sequence during the entrance.
  const accents = [0, 1, 2, 3].map(
    () => new THREE.MeshBasicMaterial({ color: PALETTE.accent.clone(), toneMapped: false })
  );
  const concrete = new THREE.MeshStandardMaterial({
    color: "#1f2329",
    roughness: 0.92,
    metalness: 0.05,
    roughnessMap: noiseTexture(256, 0.75, 1),
    envMapIntensity: 0.35,
  });
  return { chrome, shell, titanium, frame, visor, accents, concrete };
}
export type Materials = ReturnType<typeof createMaterials>;

/** Tileable value-noise texture painted on a canvas (no network assets). */
export function noiseTexture(size: number, lo: number, hi: number, seed = 7) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < size * size; i++) {
    const v = Math.round((lo + (hi - lo) * rnd()) * 255);
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  // Soften into a concrete-like grain.
  g.filter = "blur(1px)";
  g.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

/**
 * Studio reflections for the chrome: a dark room with a top softbox, two
 * cool strip lights and one low orange strip, baked through PMREM.
 * Without an environment map, metal renders flat black.
 */
export function createEnvironment(renderer: THREE.WebGLRenderer) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(24, 12, 24),
    new THREE.MeshBasicMaterial({ color: "#0b0d11", side: THREE.BackSide })
  );
  env.add(room);
  const panel = (w: number, h: number, color: THREE.ColorRepresentation, k: number) =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })
    );
  const top = panel(7, 3.5, "#ffffff", 2.6);
  top.position.set(-1, 5.6, 1);
  top.rotation.x = Math.PI / 2;
  env.add(top);
  const left = panel(0.8, 7, "#dfe8f5", 2.2);
  left.position.set(-8, 2, 2);
  left.rotation.y = Math.PI / 2;
  env.add(left);
  // Thin strip lights: crisp reflection lines running down the chrome limbs.
  for (const [x, z, k] of [[-8, -3, 3.2], [-8, 6, 2.6], [8, 4, 2.4], [-5, 9, 2.2], [5, 9, 1.8]] as const) {
    const st = panel(0.12, 8, "#ffffff", k);
    st.position.set(x, 2, z);
    st.lookAt(0, 2, 0);
    env.add(st);
  }
  const right = panel(0.45, 7, "#ffffff", 1.3);
  right.position.set(8, 2, -1);
  right.rotation.y = -Math.PI / 2;
  env.add(right);
  const front = panel(5, 2.2, "#c9d2de", 0.5);
  front.position.set(1.5, 2.4, 9);
  env.add(front);
  // Long horizontal strip at eye level: draws a clean highlight across the visor.
  const strip = panel(9, 0.22, "#ffffff", 3.2);
  strip.position.set(-1, 1.9, 9);
  env.add(strip);
  const orange = panel(10, 0.35, "#ff6326", 2.4);
  orange.position.set(0, 0.8, -9);
  env.add(orange);
  const kicker = panel(0.3, 4, "#ff8a50", 1.2);
  kicker.position.set(7, 1.6, -6);
  kicker.rotation.y = -Math.PI / 3;
  env.add(kicker);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.035);
  pmrem.dispose();
  env.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return rt.texture;
}
