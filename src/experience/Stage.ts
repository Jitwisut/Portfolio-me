import * as THREE from "three";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";
import { gsap } from "gsap";
import { motion, stage } from "@/lib/store";
import { createEnvironment, createMaterials } from "./materials";
import { Robot } from "./robot";
import { Studio } from "./studio";
import { Finale } from "./finale";
import { projects } from "@/data/projects";

export type StageOptions = {
  /** Omitted when WebGL is unavailable: the CSS3D display still flies. */
  canvas?: HTMLCanvasElement;
  cssHost: HTMLElement;
  displayEl: HTMLElement;
  /** Element whose rect is the display's final, camera-aligned position. */
  slotEl: HTMLElement;
  plateEl?: HTMLElement | null;
  typeEl?: HTMLElement | null;
  identityEl?: HTMLElement | null;
  scrimEl?: HTMLElement | null;
  lite: boolean;
  still: boolean;
  onFirstFrame?: () => void;
};

type Shot = { pos: THREE.Vector3; target: THREE.Vector3; fov: number };

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const HERO_DISPLAY_WIDTH = 0.38; // metres
const SLOT_DISTANCE = 1.0; // metres in front of the final camera
/** CSS3D works in px; 1 m = 100 px keeps the matrix3d values well-conditioned. */
const CSS_SCALE = 100;

/**
 * One camera, one ticker, two renderers (WebGL + CSS3D) — so the DOM
 * display and the robot's hand can never drift apart.
 */
export class Stage {
  private o: StageOptions;
  private renderer?: THREE.WebGLRenderer;
  private css: CSS3DRenderer;
  private scene = new THREE.Scene();
  private cssScene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  private cssCamera = new THREE.PerspectiveCamera(30, 1, 5, 6000);
  private robot: Robot;
  private studio: Studio;
  private display: CSS3DObject;
  private heroShot!: Shot;
  private finalShot!: Shot;
  private starShot!: Shot;
  private endShot!: Shot;
  private finale: Finale;
  private textLayout = "";
  private labels: HTMLElement[] = [];
  private palm = new THREE.Vector3();
  private pv = new THREE.Vector3();
  /** Hologram contact cards: measured slots, inner elements, beam endpoints. */
  private cardSlots: { x: number; y: number }[] = [];
  private cardEls: HTMLElement[] = [];
  private beamEnds = Array.from({ length: 4 }, () => new THREE.Vector3());
  private lookPt = new THREE.Vector3(0, 1.7, 3);
  private lookTmp = new THREE.Vector3();
  private aimW = 0;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private overRobot = false;
  private camPath!: THREE.CatmullRomCurve3;
  private lookPath!: THREE.CatmullRomCurve3;
  private finalPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
  private heroScale = 1;
  private vw = 1;
  private vh = 1;
  private pointer = { x: 0, y: 0 };
  private t0 = performance.now();
  private last = performance.now();
  private frames = 0;
  private filterKey = "";
  private kicked = false;
  private ro: ResizeObserver;

  // scratch
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private p2 = new THREE.Vector3();
  private s = new THREE.Vector3();
  // A camera (not Object3D): lookAt must aim -z, exactly like the real camera.
  private tmpCam = new THREE.PerspectiveCamera();

  constructor(o: StageOptions) {
    this.o = o;
    const m = createMaterials();
    this.robot = new Robot(m);
    this.robot.root.rotation.y = 0.1;
    this.robot.root.position.y = 0.08;
    this.studio = new Studio(m, { lite: o.lite, shadows: !o.lite });
    this.finale = new Finale(projects, { lite: o.lite });
    this.scene.add(this.studio.group, this.robot.root, this.finale.group);
    if (!o.lite) this.robot.meshes.forEach((mesh) => (mesh.castShadow = true));

    if (o.canvas) {
      const r = new THREE.WebGLRenderer({
        canvas: o.canvas,
        antialias: !o.lite,
        alpha: true,
        powerPreference: "high-performance",
      });
      r.setClearColor(0x000000, 0);
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.05;
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.shadowMap.enabled = !o.lite;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.scene.environment = createEnvironment(r);
      this.scene.environmentIntensity = 0;
      this.renderer = r;
    }

    this.css = new CSS3DRenderer({ element: o.cssHost });
    this.display = new CSS3DObject(o.displayEl);
    this.cssScene.add(this.display);

    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(document.documentElement);
    window.addEventListener("pointermove", this.onPointer, { passive: true });
    window.addEventListener("click", this.onClick);
    gsap.ticker.add(this.tick);
  }

  dispose() {
    gsap.ticker.remove(this.tick);
    window.removeEventListener("pointermove", this.onPointer);
    window.removeEventListener("click", this.onClick);
    this.ro.disconnect();
    this.renderer?.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
      }
    });
    this.display.removeFromParent();
  }

  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };

  /** Is the robot on screen and interactive (hero or the closing shot)? */
  private robotInteractive() {
    const st = stage.get();
    return !st.panel && (st.state === "HERO_IDLE" || st.state === "END_IDLE") && this.robot.root.visible;
  }

  private hitRobot(x: number, y: number) {
    this.ndc.set((x / this.vw) * 2 - 1, -(y / this.vh) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.intersectObjects(this.robot.meshes, false).length > 0;
  }

  /** Click the robot: it reacts (scan ring + wave/nod). */
  private onClick = (e: MouseEvent) => {
    if (e.target !== this.o.canvas || !this.robotInteractive()) return;
    if (this.hitRobot(e.clientX, e.clientY)) this.robot.react();
  };

  /** The robot fires a flare from its palm; resolves once it has burst. */
  fireworks() {
    if (this.o.still) return Promise.resolve();
    gsap.timeline()
      .to(motion, { summon: 0.85, greet: 0.4, duration: 0.35, ease: "power2.out" })
      .call(() => this.finale.fireworks.fire(this.palm))
      .to(motion, { summon: 0, greet: 1, duration: 0.9, ease: "power2.inOut" }, "+=0.6");
    return new Promise<void>((r) => setTimeout(r, 1300));
  }

  /** Measure where the hologram cards rest (their static slot wrappers). */
  private measureCards() {
    const slots = Array.from(document.querySelectorAll<HTMLElement>("[data-holo-slot]"));
    this.cardEls = slots.map((sl) => sl.querySelector<HTMLElement>("[data-holo-card]")!).filter(Boolean);
    this.cardSlots = slots.map((sl) => {
      const r = sl.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
  }

  /** World point under a screen position, at a given distance from the camera. */
  private unproject(x: number, y: number, dist: number, out: THREE.Vector3) {
    out.set((x / this.vw) * 2 - 1, -(y / this.vh) * 2 + 1, 0.5).unproject(this.camera);
    return out.sub(this.camera.position).normalize().multiplyScalar(dist).add(this.camera.position);
  }

  /** Framing depends on orientation: portrait puts the robot low and centred. */
  private shots(aspect: number) {
    const portrait = aspect < 0.9;
    this.heroShot = portrait
      ? { pos: v(0.05, 1.5, 4.7), target: v(0.05, 1.4, 0), fov: 40 }
      : aspect < 1.35
        ? { pos: v(-0.2, 1.4, 4.3), target: v(-0.2, 1.3, 0), fov: 32 }
        : { pos: v(-0.28, 1.4, 3.55), target: v(-0.28, 1.3, 0), fov: 30 };
    this.finalShot = { pos: v(-1.3, 1.34, 2.3), target: v(-3.7, 1.26, -1.7), fov: portrait ? 42 : 34 };
    // Finale: pulled far back to see the whole constellation, then a low
    // closing shot with "LET'S BUILD" behind the robot (mirrors the hero).
    this.starShot = portrait
      ? { pos: v(-2.0, 2.6, 11.5), target: v(-2.05, 2.5, -6.8), fov: 60 }
      : { pos: v(0.2, 2.1, 3.8), target: v(-1.25, 2.45, -6.8), fov: 38 };
    this.endShot = portrait
      ? { pos: v(0.05, 1.1, 4.9), target: v(0.05, 1.85, -3), fov: 46 }
      : { pos: v(0.2, 1.2, 4.3), target: v(0.05, 1.8, -3), fov: 32 };
    const h = this.heroShot;
    const f = this.finalShot;
    // A shallow arc: forward past the display, then turning away from the robot.
    this.camPath = new THREE.CatmullRomCurve3([
      h.pos.clone(),
      v(h.pos.x - 0.38, h.pos.y + 0.06, h.pos.z - 1.15),
      f.pos.clone(),
    ], false, "centripetal");
    this.lookPath = new THREE.CatmullRomCurve3([
      h.target.clone(),
      v(-1.0, 1.3, -0.4),
      f.target.clone(),
    ], false, "centripetal");
  }

  resize() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // A hidden pane / minimised window can report 0×0: an aspect of NaN would
    // poison the camera (and anything unprojected through it) for good.
    if (vw < 2 || vh < 2) return;
    this.vw = vw;
    this.vh = vh;
    this.camera.aspect = vw / vh;
    this.shots(vw / vh);
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.o.lite ? 1.25 : 1.75));
      this.renderer.setSize(vw, vh, false);
    }
    this.css.setSize(vw, vh);

    // The display element is laid out at its final on-screen pixel size, so
    // it is only ever scaled *down* by the 3D transform (keeps text crisp).
    const slot = this.o.slotEl.getBoundingClientRect();
    const el = this.o.displayEl;
    el.style.width = `${Math.round(slot.width)}px`;
    el.style.height = `${Math.round(slot.height)}px`;

    // Final pose: the plane SLOT_DISTANCE in front of the final camera whose
    // projection exactly covers the slot rect.
    const f = this.finalShot;
    const cam = this.tmpCam;
    cam.position.copy(f.pos);
    cam.lookAt(f.target);
    cam.updateMatrixWorld(true);
    const H = 2 * SLOT_DISTANCE * Math.tan(THREE.MathUtils.degToRad(f.fov / 2));
    const W = H * (vw / vh);
    const cx = (slot.left + slot.width / 2) / vw - 0.5;
    const cy = 0.5 - (slot.top + slot.height / 2) / vh;
    this.finalPose.pos.set(cx * W, cy * H, -SLOT_DISTANCE).applyMatrix4(cam.matrixWorld);
    this.finalPose.quat.copy(cam.quaternion);
    this.finalPose.scale = H / vh;
    this.heroScale = HERO_DISPLAY_WIDTH / Math.max(1, slot.width) * (vw / vh < 0.9 ? 0.9 : 1);

    // The shatter starts exactly on the landed display's rectangle.
    const ww = slot.width * this.finalPose.scale;
    const wh = slot.height * this.finalPose.scale;
    this.finale.setRect(
      this.finalPose.pos,
      new THREE.Vector3(ww, 0, 0).applyQuaternion(this.finalPose.quat),
      new THREE.Vector3(0, wh, 0).applyQuaternion(this.finalPose.quat)
    );
    this.layoutText();
    this.measureCards();
  }

  /** One line on landscape, two stacked lines on portrait. */
  private layoutText() {
    const portrait = this.vw / this.vh < 0.9;
    const key = portrait ? "p" : "l";
    if (key === this.textLayout) return;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-condensed").trim() || "sans-serif";
    // Wait for the display font so the particles spell it in Big Shoulders.
    document.fonts?.ready.then(() => {
      this.finale.setText(portrait ? ["LET'S", "BUILD"] : ["LET'S BUILD"], portrait ? 3.3 : 7.2, family, portrait ? 1.15 : 0);
    });
    this.textLayout = key;
  }

  /** Colour the shatter particles from the current project's screenshot. */
  prepareShatter(src?: string) {
    return this.finale.setImage(src);
  }

  /** Pin the DOM star labels to their stars' screen positions. */
  private placeLabels(show: number) {
    if (show <= 0.01) return;
    if (this.labels.length !== this.finale.stars.length || !this.labels[0]?.isConnected) {
      this.labels = Array.from(document.querySelectorAll<HTMLElement>("[data-star-label]"));
    }
    this.labels.forEach((el, i) => {
      const s = this.finale.stars[i];
      if (!s) return;
      this.pv.copy(s).project(this.camera);
      const x = (this.pv.x * 0.5 + 0.5) * this.vw;
      const y = (0.5 - this.pv.y * 0.5) * this.vh;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.style.opacity = (this.finale.starShown(i, motion.tour, motion.absorb) * motion.labels).toFixed(3);
    });
  }

  /** Hologram cards fly out of the palm to their slots; beams follow them. */
  private placeCards(t: number, emit: number) {
    if (emit <= 0.001) {
      if (this.cardEls[0]?.style.opacity !== "0") this.cardEls.forEach((el) => (el.style.opacity = "0"));
      return;
    }
    if (!this.cardEls.length || !this.cardEls[0].isConnected) this.measureCards();
    this.pv.copy(this.palm).project(this.camera);
    const px = (this.pv.x * 0.5 + 0.5) * this.vw;
    const py = (0.5 - this.pv.y * 0.5) * this.vh;
    const dist = this.camera.position.distanceTo(this.palm) * 0.92;
    this.cardEls.forEach((el, i) => {
      const slot = this.cardSlots[i];
      if (!slot) return;
      const e0 = THREE.MathUtils.clamp(emit * 1.6 - i * 0.2, 0, 1);
      const e = 1 - Math.pow(1 - e0, 3);
      const dx = (px - slot.x) * (1 - e);
      const dy = (py - slot.y) * (1 - e);
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${(0.25 + 0.75 * e).toFixed(3)})`;
      el.style.opacity = (e0 < 1 ? e0 * (0.65 + 0.35 * Math.abs(Math.sin(t * 38 + i))) : 1).toFixed(3);
      this.unproject(slot.x, slot.y, dist, this.beamEnds[i]);
      // Beams leave from the palm and grow with the card's flight.
      this.beamEnds[i].lerp(this.palm, 1 - e);
    });
  }

  /** Closing shot: head follows the pointer; the free arm points at a hovered card. */
  private steerRobot(dt: number, look: number, hoverCard: number) {
    const card = hoverCard >= 0 ? this.beamEnds[hoverCard] : null;
    const target = card ?? this.unproject(((this.pointer.x + 1) / 2) * this.vw, ((this.pointer.y + 1) / 2) * this.vh, 3.2, this.lookTmp);
    if (Number.isFinite(target.x + target.y + target.z)) this.lookPt.lerp(target, 1 - Math.exp(-dt * 6));
    if (!Number.isFinite(this.lookPt.x + this.lookPt.y + this.lookPt.z)) this.lookPt.set(0, 1.7, 3);
    this.robot.setLook(look > 0 ? this.lookPt : null, look);
    this.aimW += ((card ? 1 : 0) * look - this.aimW) * (1 - Math.exp(-dt * 5));
    this.robot.setAim(this.aimW > 0.001 ? this.lookPt : null, this.aimW);

    // Hover cursor over the robot (checked a few times a second).
    if (this.o.canvas && this.frames % 6 === 0) {
      const over =
        this.robotInteractive() &&
        this.hitRobot(((this.pointer.x + 1) / 2) * this.vw, ((this.pointer.y + 1) / 2) * this.vh);
      if (over !== this.overRobot) {
        this.overRobot = over;
        this.o.canvas.style.cursor = over ? "pointer" : "";
      }
    }
  }

  private tick = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const t = (now - this.t0) / 1000;
    const still = this.o.still;
    const m = motion;

    // Smoothed pointer for parallax (hero only).
    const damp = 1 - Math.exp(-dt * 3);
    m.px += ((still ? 0 : this.pointer.x) - m.px) * damp;
    m.py += ((still ? 0 : this.pointer.y) - m.py) * damp;
    const heroK = 1 - m.dive;
    // Parallax returns in the finale (no camera-aligned display to keep still).
    const parK = Math.max(heroK, Math.max(m.finale, m.end) * 0.6);

    /* camera */
    const d = THREE.MathUtils.clamp(m.dive, 0, 1);
    this.camPath.getPoint(d, this.p);
    this.lookPath.getPoint(d, this.p2);
    // Reveal: a slow push-in from slightly further back.
    this.p.z += (1 - m.reveal) * 0.35 * heroK;
    let fov = this.heroShot.fov + (this.finalShot.fov - this.heroShot.fov) * d;
    if (m.finale > 0 || m.end > 0) {
      const f = m.finale;
      const e = m.end;
      const S = this.starShot;
      const E = this.endShot;
      // Pull back along an arc that rises, then settle on the closing shot.
      this.p.lerp(S.pos, f);
      this.p.y += Math.sin(Math.PI * f) * 0.6 * (1 - e);
      this.p2.lerp(S.target, f);
      fov += (S.fov - fov) * f;
      this.p.lerp(E.pos, e);
      this.p.y += Math.sin(Math.PI * e) * 0.35;
      this.p2.lerp(E.target, e);
      fov += (E.fov - fov) * e;
    }
    if (m.shake > 0) {
      const a = m.shake * 0.05;
      this.p.x += (Math.random() - 0.5) * a;
      this.p.y += (Math.random() - 0.5) * a;
      this.p2.x += (Math.random() - 0.5) * a * 2;
    }
    this.p.x += m.px * 0.14 * parK;
    this.p.y += -m.py * 0.07 * parK;
    this.camera.position.copy(this.p);
    this.camera.lookAt(this.p2);
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    /* robot + studio */
    this.robot.update(t, dt, m, still);
    this.robot.setAccents([m.a0, m.a1, m.a2, m.a3], m.charge);
    this.robot.root.updateMatrixWorld(true);
    this.robot.displayAnchor.getWorldPosition(this.palm);
    this.palm.y += 0.02;
    this.placeCards(t, m.emit);
    this.finale.update(t, this.renderer?.getPixelRatio() ?? 1, m, this.palm, this.camera.position, this.beamEnds);
    this.steerRobot(dt, m.look, m.hoverCard);
    // In deep space the unlit studio would only show as black slabs.
    this.studio.group.visible = !(m.finale > 0.5 && m.reveal < 0.04);
    this.placeLabels(m.finale);
    this.studio.update(t, m.reveal, this.renderer?.getPixelRatio() ?? 1);
    this.scene.environmentIntensity = m.reveal;
    // Moving reflections: the studio's light rig slowly orbits.
    this.scene.environmentRotation.set(0, Math.sin(t * 0.12) * 0.35 * (still ? 0 : 1) + m.px * 0.15, 0);

    /* display */
    const k = THREE.MathUtils.clamp(m.detach, 0, 1);
    this.robot.displayAnchor.getWorldPosition(this.p);
    const bob = still ? 0 : Math.sin(t * 1.3) * 0.012;
    this.p.y += bob * (1 - k);
    this.e.set(
      -0.16 + (still ? 0 : Math.sin(t * 0.9) * 0.025),
      0.36 + (still ? 0 : Math.sin(t * 0.6) * 0.03),
      0.04
    );
    this.q.setFromEuler(this.e);
    const fp = this.finalPose;
    // Position: eased blend with an arc that swings toward the camera.
    this.p2.copy(this.p).lerp(fp.pos, k);
    const arc = Math.sin(Math.PI * k);
    this.p2.x -= arc * 0.22;
    this.p2.y += arc * 0.14;
    // Rotation: slerp plus a flourish that unwinds by the end.
    this.q2.copy(this.q).slerp(fp.quat, k);
    this.e.set(arc * 0.32, -arc * 0.5, arc * 0.18);
    this.q.setFromEuler(this.e);
    this.q2.multiply(this.q);
    // Project-switch kick.
    if (m.switchYaw || m.switchPitch) {
      this.e.set(m.switchPitch, m.switchYaw, 0);
      this.q.setFromEuler(this.e);
      this.q2.multiply(this.q);
    }
    const sc = this.heroScale * Math.pow(fp.scale / this.heroScale, k);
    this.display.position.copy(this.p2).multiplyScalar(CSS_SCALE);
    this.display.quaternion.copy(this.q2);
    this.s.setScalar(sc * CSS_SCALE);
    this.display.scale.copy(this.s);
    this.o.displayEl.style.setProperty("--glow", m.glow.toFixed(3));
    this.o.displayEl.style.setProperty("--reveal", m.reveal.toFixed(3));

    /* DOM layers */
    const plate = this.o.plateEl;
    if (plate) {
      const shift = -d * 0.18 * this.vw + m.px * -10 * heroK;
      plate.style.transform = `translate3d(${shift.toFixed(1)}px, ${(m.py * -6 * heroK).toFixed(1)}px, 0) scale(${(1 + d * 0.16).toFixed(4)})`;
    }
    if (this.o.typeEl) {
      this.o.typeEl.style.transform = `translate3d(${(m.px * -16).toFixed(1)}px, ${(m.py * -8).toFixed(1)}px, 0)`;
    }
    if (this.o.identityEl) {
      this.o.identityEl.style.transform = `perspective(900px) rotateY(${(m.px * 7).toFixed(2)}deg) rotateX(${(-m.py * 6).toFixed(2)}deg) translate3d(${(m.px * 8).toFixed(1)}px, ${(m.py * 5).toFixed(1)}px, 0)`;
    }
    // Depth of field + motion blur stand-in: blur peaks mid-dive, settles to a soft DOF.
    if (!this.o.lite) {
      const blur = (Math.sin(Math.PI * d) * 7 + d * 2.5) * (1 - Math.max(m.finale, m.end));
      const key = blur.toFixed(1);
      if (key !== this.filterKey) {
        this.filterKey = key;
        const f = blur > 0.05 ? `blur(${key}px)` : "none";
        if (this.o.canvas) this.o.canvas.style.filter = f;
        if (plate) plate.style.filter = f;
      }
    }
    if (this.o.scrimEl) this.o.scrimEl.style.opacity = (d * 0.55 * (1 - Math.max(m.finale, m.end))).toFixed(3);
    // The landed 2D window takes the same project-switch kick.
    const kick = m.switchYaw || m.switchPitch;
    if (kick || this.kicked) {
      this.o.slotEl.style.transform = kick
        ? `perspective(1600px) rotateY(${(-m.switchYaw * 57.3).toFixed(2)}deg) rotateX(${(m.switchPitch * 57.3).toFixed(2)}deg)`
        : "";
      this.kicked = !!kick;
    }

    /* render */
    if (this.renderer) {
      // In project mode the studio is mostly hidden and blurred: half rate.
      const skip = d >= 1 && m.detach >= 1 && m.particles === 0 && this.frames % 2 === 1;
      if (!skip) this.renderer.render(this.scene, this.camera);
    }
    const cc = this.cssCamera;
    cc.position.copy(this.camera.position).multiplyScalar(CSS_SCALE);
    cc.quaternion.copy(this.camera.quaternion);
    cc.fov = this.camera.fov;
    cc.aspect = this.camera.aspect;
    cc.updateProjectionMatrix();
    cc.updateMatrixWorld();
    this.css.render(this.cssScene, cc);
    this.frames++;
    if (this.frames === 2) this.o.onFirstFrame?.();
  };
}
