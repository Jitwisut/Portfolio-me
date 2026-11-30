import { gsap } from "gsap";
import { Observer } from "gsap/Observer";
import { flushSync } from "react-dom";
import { motion, stage, type SceneState } from "@/lib/store";
import { projects } from "@/data/projects";

gsap.registerPlugin(Observer);

/**
 * The Director owns every transition. It is the only code that changes
 * `stage.state`, and it refuses input unless the scene is idle — so
 * transitions can never overlap or double-fire.
 */
export class Director {
  private root: HTMLElement;
  private display: HTMLElement;
  private still: boolean;
  private observer?: Observer;
  private tl?: gsap.core.Timeline;
  private lastWheel = -Infinity;
  /** Start time of the current wheel stream (a new one begins after a 200ms gap). */
  private streamStart = 0;
  private consumedStream = -1;
  private settledAt = 0;
  /** Touch: one step per touchstart, however long the drag. */
  private touchStream = 0;
  private consumedTouch = -1;
  private disposeFns: (() => void)[] = [];

  /** Colours the shatter from a screenshot; resolves when ready. */
  private onShatter: (src?: string) => Promise<void>;
  private enterTl?: gsap.core.Timeline;
  private outroTl?: gsap.core.Timeline;

  constructor(
    root: HTMLElement,
    display: HTMLElement,
    opts: { still: boolean; onShatter?: (src?: string) => Promise<void> }
  ) {
    this.onShatter = opts.onShatter ?? (async () => {});
    this.root = root;
    this.display = display;
    this.still = opts.still;
    this.bindInput();
  }

  dispose() {
    this.tl?.kill();
    this.observer?.kill();
    this.disposeFns.forEach((f) => f());
  }

  private $ = (sel: string) => Array.from(this.root.querySelectorAll<HTMLElement>(sel));
  /** Elements outside the stage root (the fixed nav). */
  private doc = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel));
  private all = (sel: string) => [...this.$(sel), ...Array.from(this.display.querySelectorAll<HTMLElement>(sel))];

  /** Which surface shows the display: the travelling CSS3D one, or the landed 2D one. */
  private surface(v: "2d" | "3d") {
    this.root.dataset.surface = v;
  }

  private go(state: SceneState) {
    stage.set({ state });
  }

  /* ---------------- input ---------------- */

  private bindInput() {
    const onWheel = (e: WheelEvent) => {
      const now = e.timeStamp || performance.now();
      if (now - this.lastWheel > 200) this.streamStart = now;
      this.lastWheel = now;
    };
    window.addEventListener("wheel", onWheel, { passive: true, capture: true });
    this.disposeFns.push(() => window.removeEventListener("wheel", onWheel, { capture: true }));
    const onTouch = (e: TouchEvent) => (this.touchStream = e.timeStamp || performance.now());
    window.addEventListener("touchstart", onTouch, { passive: true, capture: true });
    this.disposeFns.push(() => window.removeEventListener("touchstart", onTouch, { capture: true }));

    this.observer = Observer.create({
      // window, not the stage root: the fixed nav sits outside the root and
      // a wheel over it must still drive the scene.
      target: window,
      type: "wheel,touch",
      wheelSpeed: -1,
      tolerance: 12,
      dragMinimum: 6,
      preventDefault: true,
      ignore: "[data-scroll-region], [role=dialog]",
      onUp: (self) => this.fromGesture(1, self),
      onDown: (self) => this.fromGesture(-1, self),
      onLeft: (self) => self.event.type.startsWith("touch") && this.fromGesture(1, self),
      onRight: (self) => self.event.type.startsWith("touch") && this.fromGesture(-1, self),
    });

    const onKey = (e: KeyboardEvent) => {
      if (stage.get().mode !== "cinematic") return;
      if (stage.get().panel) {
        if (e.key === "Escape") stage.set({ panel: null });
        return;
      }
      const t = e.target instanceof Element ? e.target : null;
      const typing = t?.closest("input, textarea, select, [contenteditable]");
      if (typing) return;
      const onControl = t?.closest("a, button");
      switch (e.key) {
        case "ArrowDown":
        case "ArrowRight":
        case "PageDown":
          e.preventDefault();
          this.step(1);
          break;
        case " ":
          if (onControl) return;
          e.preventDefault();
          this.step(e.shiftKey ? -1 : 1);
          break;
        case "ArrowUp":
        case "ArrowLeft":
        case "PageUp":
          e.preventDefault();
          this.step(-1);
          break;
        case "Home":
          e.preventDefault();
          this.home();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    this.disposeFns.push(() => window.removeEventListener("keydown", onKey));
  }

  private fromGesture(dir: 1 | -1, self: Observer) {
    if (self.event.type === "wheel") {
      // One wheel gesture = one step. Trackpad inertia keeps streaming for a
      // second or more, so a stream that began before the scene settled (or
      // already produced a step) is ignored until a 200ms pause starts a new one.
      if (this.streamStart <= this.settledAt || this.streamStart === this.consumedStream) return;
      this.consumedStream = this.streamStart;
    } else {
      if (this.touchStream === this.consumedTouch) return;
      this.consumedTouch = this.touchStream;
    }
    this.step(dir);
  }

  private ok() {
    const s = stage.get();
    return s.mode === "cinematic" && s.ready && !s.panel && stage.isIdle();
  }

  private settle(state: SceneState) {
    this.go(state);
    this.settledAt = performance.now();
    // Keep keyboard users oriented: the control they used may now be inert.
    const target =
      state === "HERO_IDLE"
        ? "[data-hero-cta]"
        : state === "CONSTELLATION_IDLE"
          ? "[data-star-label]"
          : state === "END_IDLE"
            ? "[data-end-cta]"
            : "[data-project-title]";
    const a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body || a.closest("[inert]") || !a.isConnected) {
      this.root.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
    }
  }

  /* ---------------- public commands ---------------- */

  step(dir: 1 | -1) {
    // Long finale sequences: scrolling forward fast-forwards them.
    const st = stage.get().state;
    if (dir === 1 && (st === "FINALE_ENTER" || st === "FINALE_OUTRO")) {
      const tl = st === "FINALE_ENTER" ? this.enterTl : this.outroTl;
      if (tl && !tl.reversed() && tl.isActive()) tl.timeScale(5);
      return;
    }
    if (!this.ok()) return;
    const { state, index } = stage.get();
    if (state === "HERO_IDLE") {
      if (dir === 1) this.dive(0);
      return;
    }
    if (state === "CONSTELLATION_IDLE") return dir === 1 ? this.outro() : this.finaleBack();
    if (state === "END_IDLE") return dir === -1 ? this.outroBack() : undefined;
    const next = index + dir;
    if (next < 0) return this.returnToHero();
    if (next >= projects.length) return this.finaleEnter();
    this.switchTo(next, dir);
  }

  goto(i: number) {
    if (!this.ok()) return;
    const { state, index } = stage.get();
    if (state === "HERO_IDLE") return this.dive(i);
    if (state === "END_IDLE") return this.resetToHero(i);
    if (state === "CONSTELLATION_IDLE") {
      // Fly back into the display, then on to the chosen project.
      return this.finaleBack(() => {
        const cur = stage.get().index;
        if (i !== cur) this.switchTo(i, i > cur ? 1 : -1);
      });
    }
    if (i !== index) this.switchTo(i, i > index ? 1 : -1);
  }

  home() {
    if (!this.ok()) return;
    const st = stage.get().state;
    if (st === "PROJECT_IDLE") this.returnToHero();
    if (st === "CONSTELLATION_IDLE" || st === "END_IDLE") this.resetToHero();
  }

  /** "Selected Work": enter the reel from the hero. */
  work() {
    if (!this.ok()) return;
    if (stage.get().state === "HERO_IDLE") this.dive(stage.get().index);
  }

  /* ---------------- timelines ---------------- */

  intro() {
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    const S = this.still ? 0.35 : 1;
    if (this.still) {
      tl.set(motion, { reveal: 1, a0: 1, a1: 1, a2: 1, a3: 1 })
        .to([...this.doc("[data-nav-item]"), ...this.$("[data-identity], [data-identity] [data-layer], [data-hero-copy] [data-in], [data-scroll-cue]")], { opacity: 1, duration: 0.6 }, 0)
        .set(this.$("[data-word] .ch"), { yPercent: 0, y: 0 }, 0);
      return;
    }
    tl.fromTo(
      this.doc("[data-nav-item]"),
      { y: -48, opacity: 0 },
      { y: 0, opacity: 1, duration: 1.1, ease: "elastic.out(1, 0.75)", stagger: 0.06 },
      0.1
    )
      .fromTo(
        this.$("[data-word] .ch"),
        { yPercent: 112, y: 0 },
        { yPercent: 0, duration: 1.25 * S, ease: "power4.out", stagger: 0.05 },
        0.2
      )
      .fromTo(motion, { reveal: 0 }, { reveal: 1, duration: 2.0, ease: "power2.inOut" }, 0.15)
      // Accent lights switch on in sequence with a short fluorescent stutter.
      .add(this.lightUp("a0"), 1.0)
      .add(this.lightUp("a1"), 1.18)
      .add(this.lightUp("a2"), 1.36)
      .add(this.lightUp("a3"), 1.54)
      .fromTo(this.$("[data-identity]"), { opacity: 0, scaleY: 0.4 }, { opacity: 1, scaleY: 1, duration: 0.5, ease: "power3.out" }, 1.1)
      .fromTo(
        this.$("[data-identity] [data-layer]"),
        { opacity: 0, x: (i) => (i % 2 ? 18 : -18), y: (i) => (i === 0 ? 0 : 10), scaleX: (i) => (i === 0 ? 0.2 : 1) },
        { opacity: 1, x: 0, y: 0, scaleX: 1, duration: 0.75, stagger: 0.07 },
        1.2
      )
      .fromTo(this.$("[data-hero-copy] [data-in]"), { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.09 }, 1.35)
      .fromTo(this.$("[data-scroll-cue]"), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.8 }, 2.2);
    this.tl = tl;
  }

  private lightUp(key: "a0" | "a1" | "a2" | "a3") {
    return gsap.timeline()
      .to(motion, { [key]: 0.7, duration: 0.05, ease: "none" })
      .to(motion, { [key]: 0.1, duration: 0.06, ease: "none" })
      .to(motion, { [key]: 1, duration: 0.25, ease: "power2.out" });
  }

  private dive(index: number) {
    if (stage.get().index !== index) flushSync(() => stage.set({ index }));
    this.go("HERO_EXIT");
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    this.tl = tl;
    const meta = () => this.$("[data-meta] [data-in]");
    const controls = () => this.$("[data-controls] [data-in]");

    if (this.still) {
      // Reduced motion: a quiet crossfade instead of the camera move.
      tl.to(this.$("[data-hero-ui], [data-word]"), { opacity: 0, duration: 0.3 })
        .set(motion, { activate: 1, dive: 1, detach: 1, glow: 1 })
        .call(() => this.go("CAMERA_DIVE"))
        .call(() => this.go("PROJECT_ENTER"))
        .call(() => this.surface("2d"))
        .fromTo([...this.$("[data-meta]"), ...meta(), ...controls()], { opacity: 0 }, { opacity: 1, duration: 0.3, clearProps: "clipPath" }, "<")
        .call(() => this.settle("PROJECT_IDLE"));
      return;
    }

    // Phase A — activation (0 → 0.55s)
    tl.to(motion, { activate: 1, duration: 0.8, ease: "power2.inOut" }, 0)
      .to(motion, { glow: 1, duration: 0.7, ease: "power2.out" }, 0.05)
      .to(this.$("[data-word] .ch"), { yPercent: -112, duration: 0.6, ease: "power3.in", stagger: 0.025 }, 0)
      .to(this.$("[data-hero-copy] [data-in]"), { y: -24, opacity: 0, duration: 0.42, ease: "power2.in", stagger: 0.03 }, 0)
      .to(this.$("[data-scroll-cue]"), { opacity: 0, duration: 0.3 }, 0)
      .to(this.$("[data-identity] [data-layer]"), { opacity: 0, x: 14, scaleX: (i) => (i === 0 ? 0.3 : 1), duration: 0.38, ease: "power2.in", stagger: { each: 0.03, from: "end" } }, 0.02)
      .to(this.$("[data-identity]"), { opacity: 0, scaleY: 0.6, duration: 0.35, ease: "power2.in" }, 0.22)
      // Phase B — camera dive (0.5 → 1.65s)
      .call(() => this.go("CAMERA_DIVE"), [], 0.5)
      .to(motion, { dive: 1, duration: 1.2, ease: "power3.inOut" }, 0.5)
      .to(motion, { detach: 1, duration: 1.08, ease: "power2.inOut" }, 0.6)
      // Phase C — interface reveal (1.55 → 2.3s)
      .call(() => this.go("PROJECT_ENTER"), [], 1.55)
      .to(this.display, { "--browser": 1, duration: 0.3, ease: "power2.out" }, 1.38)
      .call(() => this.surface("2d"), [], 1.7)
      .add(this.flash(), 1.7)
      .fromTo(this.$("[data-meta]"), { opacity: 0, clipPath: "inset(0 0 100% 0)" }, { opacity: 1, clipPath: "inset(0 0 0% 0)", duration: 0.55, ease: "power3.inOut" }, 1.62)
      .fromTo(meta(), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.05 }, 1.72)
      .fromTo(controls(), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.04 }, 1.85)
      .call(() => this.settle("PROJECT_IDLE"), [], 2.3);
  }

  private flash() {
    const el = this.root.querySelector("[data-browser2d] [data-flash]");
    return gsap.timeline()
      .fromTo(el, { opacity: 0 }, { opacity: 0.9, duration: 0.07, ease: "none" })
      .to(el, { opacity: 0, duration: 0.45, ease: "power2.out" });
  }

  private returnToHero() {
    this.go("RETURN_TO_HERO");
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    this.tl = tl;
    const meta = this.$("[data-meta] [data-in]");
    const controls = this.$("[data-controls] [data-in]");

    if (this.still) {
      tl.to([...this.$("[data-meta]"), ...meta, ...controls], { opacity: 0, duration: 0.25 })
        .call(() => this.surface("3d"))
        .set(this.display, { "--browser": 0 })
        .set(motion, { activate: 0, dive: 0, detach: 0, glow: 0 })
        .set(this.$("[data-word] .ch"), { yPercent: 0 })
        .set(this.$("[data-identity], [data-identity] [data-layer]"), { opacity: 1, x: 0, scaleX: 1, scaleY: 1 })
        .set(this.$("[data-hero-copy] [data-in]"), { opacity: 1, y: 0 })
        .to(this.$("[data-hero-ui], [data-word]"), { opacity: 1, duration: 0.3 })
        .call(() => this.settle("HERO_IDLE"));
      return;
    }

    tl.call(() => this.surface("3d"), [], 0)
      .set(this.$("[data-hero-ui]"), { opacity: 1 }, 0)
      .to([...meta, ...controls], { opacity: 0, y: -10, duration: 0.3, ease: "power2.in", stagger: 0.015 }, 0)
      .to(this.$("[data-meta]"), { opacity: 0, clipPath: "inset(0 0 100% 0)", duration: 0.4, ease: "power3.in" }, 0.15)
      .to(this.display, { "--browser": 0, duration: 0.45, ease: "power2.inOut" }, 0.35)
      // Arm is already reaching out (off-screen) to receive the display.
      .set(motion, { activate: 1 }, 0)
      .to(motion, { dive: 0, duration: 1.3, ease: "power3.inOut" }, 0.15)
      .to(motion, { detach: 0, duration: 1.2, ease: "power2.inOut" }, 0.2)
      // Catch: a small recoil as it lands, then the arm draws it back in.
      .to(motion, { catch: 1, duration: 0.16, ease: "power2.out" }, 1.36)
      .to(motion, { catch: 0, duration: 0.55, ease: "power2.inOut" }, 1.52)
      .to(motion, { activate: 0, duration: 0.8, ease: "power2.inOut" }, 1.4)
      .to(motion, { glow: 0, duration: 0.7, ease: "power2.inOut" }, 1.4)
      .fromTo(this.$("[data-word] .ch"), { yPercent: 112 }, { yPercent: 0, duration: 1.0, ease: "power4.out", stagger: 0.04 }, 1.2)
      .fromTo(this.$("[data-identity]"), { opacity: 0, scaleY: 0.6 }, { opacity: 1, scaleY: 1, duration: 0.45, ease: "power3.out" }, 1.4)
      .fromTo(
        this.$("[data-identity] [data-layer]"),
        { opacity: 0, x: 14, scaleX: (i) => (i === 0 ? 0.3 : 1) },
        { opacity: 1, x: 0, scaleX: 1, duration: 0.6, stagger: 0.05 },
        1.5
      )
      .fromTo(this.$("[data-hero-copy] [data-in]"), { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.07 }, 1.5)
      .to(this.$("[data-scroll-cue]"), { opacity: 1, y: 0, duration: 0.6 }, 1.9)
      .call(() => this.settle("HERO_IDLE"), [], 2.2);
  }

  private switchTo(next: number, dir: 1 | -1) {
    this.go("PROJECT_SWITCH");
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    this.tl = tl;
    const preview = () => this.root.querySelector<HTMLElement>("[data-browser2d] [data-preview]");
    const scan = this.root.querySelector<HTMLElement>("[data-browser2d] [data-scan]");
    const meta = () => this.$("[data-meta] [data-in]");

    if (this.still) {
      tl.to([preview(), ...meta()], { opacity: 0, duration: 0.2 })
        .call(() => flushSync(() => stage.set({ index: next })))
        .add(() => {
          gsap.fromTo([preview(), ...meta()], { opacity: 0 }, { opacity: 1, duration: 0.25 });
        })
        .call(() => this.settle("PROJECT_IDLE"), [], "+=0.25");
      return;
    }

    // 1. metadata retracts
    tl.to(meta(), { opacity: 0, x: -14 * dir, duration: 0.2, ease: "power2.in", stagger: 0.015 }, 0)
      // 2. preview fades with a directional smear
      .to(preview(), { opacity: 0, x: -50 * dir, skewX: 5 * dir, filter: "blur(8px) saturate(0.4)", duration: 0.3, ease: "power2.in" }, 0.04)
      // 3. the display turns slightly in 3D and settles back
      .to(motion, { switchYaw: 0.13 * dir, switchPitch: -0.03, duration: 0.36, ease: "power2.inOut" }, 0)
      .to(motion, { switchYaw: 0, switchPitch: 0, duration: 0.5, ease: "power3.out" }, 0.36)
      // 4. scan sweep
      .fromTo(scan, { opacity: 1, backgroundPosition: "0 100%, 0 0" }, { backgroundPosition: "0 -20%, 0 0", duration: 0.42, ease: "power1.inOut" }, 0.24)
      .to(scan, { opacity: 0, duration: 0.14 }, 0.6)
      // 5. swap content and reveal
      .call(() => {
        flushSync(() => stage.set({ index: next }));
        gsap.fromTo(
          preview(),
          { opacity: 0, x: 50 * dir, skewX: -4 * dir, filter: "blur(8px) saturate(0.4)" },
          { opacity: 1, x: 0, skewX: 0, filter: "blur(0px) saturate(1)", duration: 0.4, ease: "power3.out", clearProps: "filter,transform" }
        );
        // 6. new information assembles
        gsap.fromTo(meta(), { opacity: 0, y: 14, x: 0 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", stagger: 0.035, delay: 0.06 });
      }, [], 0.38)
      .call(() => this.settle("PROJECT_IDLE"), [], 0.86);
  }

  /* ---------------- finale ---------------- */

  /**
   * Last project → the display shatters into particles coloured like its
   * screenshot, the camera pulls back into the dark and the particles gather
   * into a constellation (one star per project, linked by shared tech).
   * Built from reversible tweens/sets only, so "back" is just reverse().
   */
  private async finaleEnter() {
    this.go("FINALE_ENTER");
    const p = projects[stage.get().index];
    await this.onShatter(p.thumbnail ?? p.desktopPreview);
    const N = projects.length;
    const STEP = 0.7; // seconds per star in the tour

    const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
    this.enterTl = tl;
    const meta = this.$("[data-meta] [data-in]");
    const controls = this.$("[data-controls] [data-in]");
    const scan = this.root.querySelector("[data-browser2d] [data-scan]");
    const tourStart = 1.9;
    const tourEnd = tourStart + N * STEP + 0.4;
    tl.to([...meta, ...controls], { opacity: 0, y: -10, duration: 0.3, ease: "power2.in", stagger: 0.012 }, 0)
      .to(this.$("[data-meta]"), { opacity: 0, clipPath: "inset(0 0 100% 0)", duration: 0.35, ease: "power3.in" }, 0.05)
      // Anticipation: a scan sweep charges the window just before it breaks.
      .fromTo(scan, { opacity: 1, backgroundPosition: "0 100%, 0 0" }, { backgroundPosition: "0 -20%, 0 0", duration: 0.32, ease: "power2.in", immediateRender: false }, 0)
      .set(scan, { opacity: 0 }, 0.34)
      // Shatter: swap the window for particles sitting exactly on its pixels.
      .set(this.root, { attr: { "data-surface": "none" } }, 0.34)
      .set(motion, { particles: 1 }, 0.34)
      .to(motion, { explode: 1, duration: 1.4, ease: "expo.out" }, 0.34)
      .to(motion, { finale: 1, duration: 2.0, ease: "power2.inOut" }, 0.45)
      .to(motion, { reveal: 0, duration: 0.9, ease: "power2.inOut" }, 0.4)
      .to(this.$("[data-finale-bg]"), { opacity: 1, duration: 1.0, ease: "power2.inOut" }, 0.4)
      .set(motion, { robotVis: 0 }, 1.3)
      // Stars ignite one by one, each with its own entrance; the camera holds the wide shot.
      .set(motion, { labels: 1 }, tourStart)
      .to(motion, { tour: N + 0.6, duration: N * STEP + 0.6, ease: "none" }, tourStart)
      .fromTo(this.$("[data-const-in]"), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.08 }, tourEnd + 0.3);

    if (this.still) return this.cut(() => tl.progress(1), () => this.settle("CONSTELLATION_IDLE"));
    tl.eventCallback("onComplete", () => {
      tl.timeScale(1);
      this.settle("CONSTELLATION_IDLE");
    });
    tl.play(0);
  }

  /** Constellation → back into the last project's display. */
  private finaleBack(then?: () => void) {
    const tl = this.enterTl;
    if (!tl) return;
    this.go("FINALE_EXIT");
    const done = () => {
      tl.eventCallback("onReverseComplete", null);
      tl.timeScale(1);
      this.settle("PROJECT_IDLE");
      then?.();
    };
    if (this.still) return this.cut(() => tl.progress(0), done);
    tl.eventCallback("onReverseComplete", done);
    tl.timeScale(3.2).reverse();
  }

  /**
   * Constellation → finale: the robot rises out of the dark, raises its palm
   * and draws every star into it (streams of light, rising glow, a tremor),
   * releases a flash and a shockwave, then fires a laser that writes
   * "LET'S BUILD" across the sky — and projects its contact holograms.
   */
  private outro() {
    this.go("FINALE_OUTRO");
    const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
    this.outroTl = tl;
    const flash = this.$("[data-flash-full]");
    tl.to(this.$("[data-const-in]"), { opacity: 0, duration: 0.3, stagger: 0.015, ease: "power2.in" }, 0)
      // Camera settles in front of the robot, the constellation behind it.
      .to(motion, { end: 1, duration: 2.2, ease: "power2.inOut" }, 0.1)
      .set(motion, { robotVis: 1, a0: 0, a1: 0, a2: 0, a3: 0, activate: 0, detach: 0 }, 0.5)
      .to(motion, { reveal: 0.6, duration: 1.4, ease: "power2.inOut" }, 0.7)
      .to(this.$("[data-finale-bg]"), { opacity: 0.8, duration: 1.4, ease: "power2.inOut" }, 0.7)
      .add(this.lightUp("a0"), 1.4)
      .add(this.lightUp("a1"), 1.55)
      .add(this.lightUp("a2"), 1.7)
      .add(this.lightUp("a3"), 1.85)
      // Summon: palm raised, stars stream in, glow and tremor build.
      .to(motion, { summon: 1, duration: 1.0, ease: "power2.inOut" }, 1.4)
      .to(motion, { absorb: 1, duration: 2.3, ease: "power2.in" }, 2.2)
      .to(motion, { labels: 0, duration: 0.5 }, 2.2)
      .to(motion, { charge: 1, duration: 2.3, ease: "power2.in" }, 2.2)
      // Release: flash, shockwave, shake.
      .fromTo(flash, { opacity: 0 }, { opacity: 0.95, duration: 0.07, ease: "none" }, 4.5)
      .to(flash, { opacity: 0, duration: 0.9, ease: "power2.out" }, 4.57)
      .to(motion, { burst: 1, duration: 1.1, ease: "power2.out" }, 4.5)
      .fromTo(motion, { shake: 1 }, { shake: 0, duration: 0.8, ease: "power2.out", immediateRender: false }, 4.5)
      .to(motion, { charge: 0.45, duration: 0.5 }, 4.55)
      .to(motion, { reveal: 0.9, duration: 0.6 }, 4.5)
      // Laser writing.
      .to(motion, { write: 1, duration: 2.6, ease: "power1.inOut" }, 4.9)
      // Lower the arm to an open palm and project the contact holograms.
      .to(motion, { summon: 0, greet: 1, duration: 1.1, ease: "power2.inOut" }, 7.4)
      .to(motion, { charge: 0, duration: 0.8 }, 7.6)
      .to(motion, { emit: 1, duration: 1.4, ease: "power2.out" }, 8.0)
      .fromTo(this.$("[data-end-in]"), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.07 }, 8.5)
      .to(motion, { look: 1, duration: 0.8, ease: "power2.inOut" }, 8.9);

    if (this.still) return this.cut(() => tl.progress(1), () => this.settle("END_IDLE"));
    tl.eventCallback("onComplete", () => {
      tl.timeScale(1);
      this.settle("END_IDLE");
    });
    tl.play(0);
  }

  private outroBack() {
    const tl = this.outroTl;
    if (!tl) return;
    this.go("FINALE_OUTRO");
    const done = () => {
      tl.eventCallback("onReverseComplete", null);
      tl.timeScale(1);
      this.settle("CONSTELLATION_IDLE");
    };
    if (this.still) return this.cut(() => tl.progress(0), done);
    tl.eventCallback("onReverseComplete", done);
    tl.timeScale(3).reverse();
  }

  /** Replay / Home from the finale: fade to black, rebuild the hero, fade in. */
  private resetToHero(diveTo?: number) {
    const black = this.$("[data-blackout]");
    this.go(stage.get().state === "END_IDLE" ? "FINALE_OUTRO" : "FINALE_EXIT");
    gsap.timeline()
      .to(black, { opacity: 1, duration: 0.6, ease: "power2.inOut" })
      .call(() => {
        // Rewind both finale timelines (restores every value they touched).
        this.outroTl?.progress(0).kill();
        this.enterTl?.progress(0).kill();
        this.outroTl = this.enterTl = undefined;
        Object.assign(motion, {
          activate: 0, dive: 0, detach: 0, glow: 0, catch: 0, switchYaw: 0, switchPitch: 0,
          look: 0, hoverCard: -1, hover: -1, shake: 0,
        });
        this.surface("3d");
        gsap.set(this.display, { "--browser": 0 });
        gsap.set([...this.$("[data-meta]"), ...this.$("[data-meta] [data-in]"), ...this.$("[data-controls] [data-in]")], { opacity: 0 });
        gsap.set(this.$("[data-hero-ui], [data-word]"), { opacity: 1 });
        stage.reset({ state: "HERO_IDLE", index: 0 });
      })
      .add(this.heroIn(), ">")
      .to(black, { opacity: 0, duration: 0.8, ease: "power2.out" }, "<")
      .call(() => {
        this.settle("HERO_IDLE");
        if (diveTo !== undefined) this.dive(diveTo);
      }, [], "+=0.2");
  }

  /** Wordmark, identity module and copy assembling (shared by replays). */
  private heroIn() {
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.fromTo(this.$("[data-word] .ch"), { yPercent: 112, y: 0 }, { yPercent: 0, duration: this.still ? 0.01 : 1.0, ease: "power4.out", stagger: this.still ? 0 : 0.04 }, 0.1)
      .fromTo(this.$("[data-identity]"), { opacity: 0, scaleY: 0.6 }, { opacity: 1, scaleY: 1, duration: 0.45 }, 0.3)
      .fromTo(this.$("[data-identity] [data-layer]"), { opacity: 0, x: 14 }, { opacity: 1, x: 0, scaleX: 1, duration: 0.6, stagger: 0.05 }, 0.4)
      .fromTo(this.$("[data-hero-copy] [data-in]"), { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.07 }, 0.45)
      .fromTo(this.$("[data-scroll-cue]"), { opacity: 0 }, { opacity: 1, y: 0, duration: 0.6 }, 0.9);
    return tl;
  }

  /** Reduced motion: a short dip to black instead of camera moves. */
  private cut(apply: () => void, done: () => void) {
    const black = this.$("[data-blackout]");
    gsap.timeline()
      .to(black, { opacity: 1, duration: 0.25 })
      .call(apply)
      .to(black, { opacity: 0, duration: 0.3 })
      .call(done);
  }
}
