import { hasWebGL, prefersReducedMotion } from "./useClient";

export type Caps = { webgl: boolean; still: boolean; lite: boolean; touch: boolean };

let caps: Caps | undefined;

/** Device capabilities, read once on the client. */
export function getCaps(): Caps {
  if (!caps) {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const small = window.matchMedia("(max-width: 820px)").matches;
    const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
    caps = {
      webgl: hasWebGL(),
      still: prefersReducedMotion(),
      lite: touch || small || weak,
      touch,
    };
  }
  return caps;
}
