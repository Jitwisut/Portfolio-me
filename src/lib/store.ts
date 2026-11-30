import { useSyncExternalStore } from "react";

/**
 * Scene state machine. Only the Director moves between states; UI reads
 * through `useStage`. Idle states accept input, every other state is a
 * transition and input is dropped until it settles.
 */
export type SceneState =
  | "HERO_IDLE"
  | "HERO_EXIT"
  | "CAMERA_DIVE"
  | "PROJECT_ENTER"
  | "PROJECT_IDLE"
  | "PROJECT_SWITCH"
  | "RETURN_TO_HERO"
  // Finale: display shatters into a constellation, then "LET'S BUILD".
  | "FINALE_ENTER"
  | "CONSTELLATION_IDLE"
  | "FINALE_OUTRO"
  | "END_IDLE"
  | "FINALE_EXIT";

export type PanelId = "about" | "contact" | "index" | "details";

export const ALLOWED: Record<SceneState, SceneState[]> = {
  HERO_IDLE: ["HERO_EXIT"],
  HERO_EXIT: ["CAMERA_DIVE"],
  CAMERA_DIVE: ["PROJECT_ENTER"],
  PROJECT_ENTER: ["PROJECT_IDLE"],
  PROJECT_IDLE: ["PROJECT_SWITCH", "RETURN_TO_HERO", "FINALE_ENTER"],
  PROJECT_SWITCH: ["PROJECT_IDLE"],
  RETURN_TO_HERO: ["HERO_IDLE"],
  FINALE_ENTER: ["CONSTELLATION_IDLE"],
  CONSTELLATION_IDLE: ["FINALE_OUTRO", "FINALE_EXIT"],
  // FINALE_OUTRO runs both ways: forward to END_IDLE, reversed back to the stars.
  FINALE_OUTRO: ["END_IDLE", "CONSTELLATION_IDLE"],
  END_IDLE: ["FINALE_OUTRO"],
  FINALE_EXIT: ["PROJECT_IDLE"],
};

export type StageSnapshot = {
  state: SceneState;
  /** Project shown in the display. */
  index: number;
  panel: PanelId | null;
  /** Loader finished and the entrance sequence may run. */
  ready: boolean;
  /** "cinematic" = 3D stage; "list" = conventional accessible page. */
  mode: "cinematic" | "list";
};

let snap: StageSnapshot = {
  state: "HERO_IDLE",
  index: 0,
  panel: null,
  ready: false,
  mode: "cinematic",
};
const listeners = new Set<() => void>();

export const stage = {
  get: () => snap,
  set(patch: Partial<StageSnapshot>) {
    if (patch.state && patch.state !== snap.state && !ALLOWED[snap.state].includes(patch.state)) {
      console.warn(`[stage] blocked ${snap.state} → ${patch.state}`);
      delete patch.state;
    }
    snap = { ...snap, ...patch };
    listeners.forEach((l) => l());
  },
  /** Hard reset that bypasses ALLOWED — only for tearing the stage down. */
  reset(patch: Partial<StageSnapshot>) {
    snap = { ...snap, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  isIdle: () =>
    snap.state === "HERO_IDLE" ||
    snap.state === "PROJECT_IDLE" ||
    snap.state === "CONSTELLATION_IDLE" ||
    snap.state === "END_IDLE",
};

const serverSnap = snap;
export function useStage<T>(pick: (s: StageSnapshot) => T): T {
  return useSyncExternalStore(
    stage.subscribe,
    () => pick(snap),
    () => pick(serverSnap)
  );
}

/**
 * Continuous values tweened by GSAP and read every frame by the 3D loop.
 * Plain mutable numbers on purpose — no React involved.
 */
export const motion = {
  /** 0 → 1 robot fades up out of darkness. */
  reveal: 0,
  /** Accent light groups (helmet, chest, arms, plinth), switched on in sequence. */
  a0: 0,
  a1: 0,
  a2: 0,
  a3: 0,
  /** Phase A: head turns to camera, arm offers the display. */
  activate: 0,
  /** Display leaves the hand (0) for its camera-aligned slot (1). */
  detach: 0,
  /** Camera path from studio (0) to the display (1). */
  dive: 0,
  /** Small hand recoil when the display is received again. */
  catch: 0,
  /** Display glow intensity. */
  glow: 0,
  /** Project-switch yaw kick on the display, radians. */
  switchYaw: 0,
  switchPitch: 0,
  /* ---- finale ---- */
  /** Camera: project view (0) → constellation shot (1). */
  finale: 0,
  /** Camera: constellation (0) → closing shot of the robot (1). */
  end: 0,
  /** Particles: display rect → explosion cloud. */
  explode: 0,
  /** Star-by-star formation (0 → star count). */
  tour: 0,
  /** Stars stream into the robot's palm; then the laser writes the text. */
  absorb: 0,
  write: 0,
  /** Particle system visibility; star labels master opacity. */
  particles: 0,
  labels: 0,
  /** Hovered star / contact card (-1 = none). */
  hover: -1,
  hoverCard: -1,
  /** Robot: hidden in the constellation; summon/greet poses; charge glow. */
  robotVis: 1,
  greet: 0,
  summon: 0,
  charge: 0,
  /** Shockwave ring at the palm, camera shake, hologram emission, head-follow. */
  burst: 0,
  shake: 0,
  emit: 0,
  look: 0,
  /** Smoothed pointer, -1..1. */
  px: 0,
  py: 0,
};
