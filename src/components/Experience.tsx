"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { stage, useStage, motion } from "@/lib/store";
import { commands } from "@/lib/commands";
import { getCaps } from "@/lib/caps";
import { useClient } from "@/lib/useClient";
import { Wordmark, HeroUI } from "./Hero";
import Display, { Browser2D } from "./Display";
import ProjectUI from "./ProjectUI";
import FinaleUI, { FinaleBackdrop } from "./FinaleUI";
import Nav from "./Nav";
import Panels from "./Panels";
import Loader from "./Loader";
import ListView from "./ListView";

const READY_CAP_MS = 4000;

export default function Experience() {
  const mode = useStage((s) => s.mode);
  const isClient = useClient(() => true, false);
  // The CSS3D object needs a node it can own; React renders into it via a portal.
  const [displayEl] = useState(() => (typeof document === "undefined" ? null : document.createElement("div")));

  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cssHost = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const type = useRef<HTMLDivElement>(null);
  const identity = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const caps = getCaps();
    if (!caps.webgl) {
      stage.set({ mode: "list", ready: true });
      return;
    }
    if (mode !== "cinematic" || !displayEl || !root.current) return;
    document.documentElement.classList.add("cinematic");
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const [{ Stage }, { Director }] = await Promise.all([
        import("@/experience/Stage"),
        import("@/experience/director"),
      ]);
      if (disposed || !root.current) return;
      let firstFrame = false;
      const s = new Stage({
        canvas: canvas.current ?? undefined,
        cssHost: cssHost.current!,
        displayEl,
        slotEl: slot.current!,
        plateEl: plate.current,
        typeEl: type.current,
        identityEl: identity.current,
        scrimEl: scrim.current,
        lite: caps.lite,
        still: caps.still,
        onFirstFrame: () => (firstFrame = true),
      });
      const d = new Director(root.current, displayEl, {
        still: caps.still,
        onShatter: (src) => s.prepareShatter(src),
      });
      commands.step = (dir) => d.step(dir);
      commands.goto = (i) => d.goto(i);
      commands.home = () => d.home();
      commands.work = () => d.work();
      commands.fireworks = () => s.fireworks();
      if (process.env.NODE_ENV !== "production") {
        // Test hook for headless checks.
        (window as unknown as { __stage: typeof stage }).__stage = stage;
      }

      const wasReady = stage.get().ready;
      const t0 = performance.now();
      const fonts = document.fonts?.ready ?? Promise.resolve();
      let fontsReady = false;
      fonts.then(() => (fontsReady = true));
      const wait = () => {
        if (disposed) return;
        const elapsed = performance.now() - t0;
        if ((firstFrame && fontsReady && elapsed > 700) || elapsed > READY_CAP_MS) {
          stage.set({ ready: true });
          if (wasReady) {
            // Re-entering from list view: skip the entrance choreography.
            Object.assign(motion, { reveal: 1, a0: 1, a1: 1, a2: 1, a3: 1 });
          }
          d.intro();
        } else requestAnimationFrame(wait);
      };
      requestAnimationFrame(wait);

      cleanup = () => {
        d.dispose();
        s.dispose();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
      document.documentElement.classList.remove("cinematic");
      stage.reset({ state: "HERO_IDLE", panel: null });
      Object.assign(motion, {
        activate: 0, dive: 0, detach: 0, glow: 0, catch: 0, switchYaw: 0, switchPitch: 0,
        finale: 0, end: 0, explode: 0, tour: 0, absorb: 0, write: 0, particles: 0, labels: 0,
        hover: -1, hoverCard: -1, robotVis: 1, greet: 0, summon: 0, charge: 0, burst: 0, shake: 0, emit: 0, look: 0,
      });
      // GSAP leaves inline custom properties on the persistent display node.
      displayEl?.style.removeProperty("--browser");
      displayEl?.style.removeProperty("--glow");
    };
  }, [mode, displayEl]);

  if (mode === "list") return <ListView />;

  return (
    <>
      <a href="#" onClick={(e) => { e.preventDefault(); stage.set({ mode: "list" }); }} className="sr-only-focusable fixed left-4 top-4 z-[60] bg-paper px-3 py-2 text-ink">
        Skip to accessible project list
      </a>
      <div ref={root} id="main" className="stage" data-surface="3d" aria-label="The Digital Architect — interactive portfolio">
        <div className="layer">
          <div ref={plate} className="plate" />
        </div>
        <div ref={type} className="layer">
          <Wordmark />
        </div>
        <FinaleBackdrop />
        <canvas ref={canvas} className="webgl" aria-hidden />
        <div className="layer vignette" />
        <div ref={scrim} className="layer scrim" />
        <div ref={cssHost} className="css3d" />
        <div ref={slot} className="slot">
          <Browser2D />
        </div>
        <HeroUI identityRef={identity} />
        <ProjectUI />
        <FinaleUI />
        <div
          data-flash-full
          className="layer z-20"
          style={{
            opacity: 0,
            mixBlendMode: "screen",
            background: "radial-gradient(60% 60% at 50% 38%, #fff 0%, rgb(255 170 120 / 0.75) 28%, rgb(255 99 38 / 0.25) 55%, transparent 80%)",
          }}
        />
        <div data-blackout className="layer z-20 bg-ink" style={{ opacity: 0 }} />
      </div>
      <Nav />
      <Panels />
      <Loader />
      {isClient && displayEl && createPortal(<Display />, displayEl)}
    </>
  );
}
