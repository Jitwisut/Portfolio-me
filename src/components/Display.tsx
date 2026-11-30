"use client";

import { useEffect, useRef, useState } from "react";
import { addressOf, projects, type Project } from "@/data/projects";
import { useStage } from "@/lib/store";
import { commands } from "@/lib/commands";

/**
 * The floating display, rendered through a portal into the CSS3D object.
 * A glass slab in the robot's hand (`--browser: 0`) that becomes a browser
 * window (`--browser: 1`) during the dive. Once it lands, the Director hands
 * over to <Browser2D/> — the same window at the same pixels, but in a plain
 * 2D layer, so the website stays sharp and interactive.
 */
export default function Display() {
  return (
    <div className="display h-full w-full">
      <div className="glass" aria-hidden>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => commands.work()}
          className="absolute inset-0 z-10 cursor-pointer"
          aria-label="Open selected work"
        />
        <div className="glass-ui">
          <div className="glass-bar">
            <i />
            <i />
            <i />
            <b />
          </div>
          <div className="glass-col">
            <i style={{ width: "70%" }} />
            <i />
            <i style={{ width: "85%" }} />
            <i style={{ width: "55%" }} />
            <i />
          </div>
          <div className="glass-col main">
            <i />
            <i />
            <i style={{ width: "90%" }} />
            <i style={{ width: "60%" }} />
            <i className="hot" />
          </div>
        </div>
      </div>
      <div className="browser" inert aria-hidden>
        <BrowserWindow live={false} />
      </div>
    </div>
  );
}

/** The landed, camera-aligned browser window (inside the measured slot). */
export function Browser2D() {
  const state = useStage((s) => s.state);
  const interactive = state === "PROJECT_IDLE" || state === "PROJECT_SWITCH";
  return (
    <div className="browser" data-browser2d style={{ ["--browser" as string]: 1 }} inert={!interactive}>
      <BrowserWindow live />
    </div>
  );
}

function BrowserWindow({ live }: { live: boolean }) {
  const index = useStage((s) => s.index);
  const state = useStage((s) => s.state);
  const p = projects[index];
  const playing = live && (state === "PROJECT_IDLE" || state === "PROJECT_SWITCH");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const showMobile = device === "mobile" && !!p.mobilePreview;

  return (
    <>
      <div className="browser-chrome">
        <div className="flex gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-accent" />
          <span className="h-2.5 w-2.5 rounded-full bg-titanium/40" />
          <span className="h-2.5 w-2.5 rounded-full bg-titanium/25" />
        </div>
        <div className="mx-auto flex h-7 min-w-0 max-w-[60%] flex-1 items-center justify-center gap-2 rounded-md border border-line bg-black/30 px-3 font-mono text-[11.5px] text-titanium/75">
          <span aria-hidden className="text-titanium/40">⌁</span>
          <span className="truncate">{addressOf(p)}</span>
        </div>
        {p.mobilePreview && (
          <div className="flex overflow-hidden rounded border border-line font-mono text-[10px] uppercase tracking-wider">
            {(["desktop", "mobile"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDevice(d)}
                aria-pressed={device === d}
                className={`px-2 py-1 ${device === d ? "bg-titanium/15 text-paper" : "text-titanium/60"}`}
              >
                {d}
              </button>
            ))}
          </div>
        )}
        {p.liveUrl && (
          <a
            href={p.liveUrl}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[11px] uppercase tracking-[0.14em] text-titanium/80 hover:text-accent"
          >
            Open <span aria-hidden>↗</span>
            <span className="sr-only"> {p.title} live website (opens in a new tab)</span>
          </a>
        )}
      </div>
      <div className="browser-view">
        <div data-preview className="absolute inset-0" key={p.id}>
          {showMobile ? <MobileFrame p={p} /> : <Preview p={p} active={playing} live={live} />}
        </div>
        {/* Warm the neighbours so switching never waits on the network. */}
        {live &&
          [index - 1, index + 1]
            .filter((i) => i >= 0 && i < projects.length)
            .map((i) => <Prefetch key={projects[i].id} p={projects[i]} />)}
        {live && <div className="scan" data-scan />}
        {live && <div className="flash" data-flash />}
      </div>
    </>
  );
}

function Sources({ base }: { base: string }) {
  return (
    <>
      <source type="image/avif" srcSet={`${base}-960.avif 960w, ${base}-1920.avif 1920w`} sizes="64vw" />
      <source type="image/webp" srcSet={`${base}-960.webp 960w, ${base}-1920.webp 1920w`} sizes="64vw" />
    </>
  );
}

function Preview({ p, active, live }: { p: Project; active: boolean; live: boolean }) {
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  // Only the active project's video ever plays.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active) v.play().catch(() => {});
    else v.pause();
  }, [active]);

  if (p.previewVideo && !failed && live) {
    return (
      <video
        ref={video}
        className="preview-media"
        data-fit={p.fit}
        src={p.previewVideo}
        poster={p.desktopPreview}
        muted
        loop
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        aria-label={`${p.title} preview video`}
      />
    );
  }
  if (!p.desktopPreview || (failed && !p.previewVideo)) return <Placeholder p={p} />;
  return (
    <picture>
      {p.optimized && <Sources base={p.optimized} />}
      <img
        className="preview-media"
        data-fit={p.fit}
        src={p.desktopPreview}
        alt={`${p.title} — website screenshot`}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
      />
    </picture>
  );
}

function MobileFrame({ p }: { p: Project }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-[#0b0d11]">
      <div className="relative h-[88%] aspect-[9/19.5] overflow-hidden rounded-[22px] border border-titanium/30 bg-black shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element -- static asset inside a CSS-transformed layer */}
        <img className="h-full w-full object-cover object-top" src={p.mobilePreview} alt={`${p.title} — mobile screenshot`} />
      </div>
    </div>
  );
}

function Prefetch({ p }: { p: Project }) {
  if (!p.desktopPreview) return null;
  return (
    <picture className="pointer-events-none absolute h-px w-px opacity-0">
      {p.optimized && <Sources base={p.optimized} />}
      <img src={p.desktopPreview} alt="" decoding="async" />
    </picture>
  );
}

/** Designed "preview pending" state — never a broken image. */
function Placeholder({ p }: { p: Project }) {
  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden bg-[radial-gradient(60%_60%_at_50%_45%,#1a1e25,#08090c)]">
      <div
        aria-hidden
        className="absolute inset-0 opacity-40 [background:repeating-linear-gradient(90deg,transparent_0_47px,rgb(191_199_209/0.06)_47px_48px),repeating-linear-gradient(0deg,transparent_0_47px,rgb(191_199_209/0.06)_47px_48px)]"
      />
      <div className="relative text-center">
        <p className="font-condensed text-[clamp(3rem,7vw,7rem)] font-extrabold uppercase leading-none text-titanium/20">
          {p.title}
        </p>
        <p className="label mt-4">Preview pending — add desktopPreview in projects.ts</p>
      </div>
    </div>
  );
}
