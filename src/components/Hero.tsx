"use client";

import type { Ref } from "react";
import { identity, profile } from "@/data/profile";
import { useStage } from "@/lib/store";
import { useClient } from "@/lib/useClient";
import { commands } from "@/lib/commands";

const heroStates = ["HERO_IDLE", "HERO_EXIT", "RETURN_TO_HERO"];

/** Oversized name, rendered *behind* the WebGL canvas so the robot overlaps it. */
export function Wordmark() {
  return (
    <div className="wordmark" data-word aria-hidden>
      <span className="clip">
        {identity.wordmark.split("").map((c, i) => (
          <span className="ch" key={i}>
            {c}
          </span>
        ))}
      </span>
    </div>
  );
}

export function HeroUI({ identityRef }: { identityRef: Ref<HTMLDivElement> }) {
  const state = useStage((s) => s.state);
  const active = heroStates.includes(state);
  const year = useClient(() => String(new Date().getFullYear()), "");

  return (
    <div className="layer" data-hero-ui inert={!active} aria-hidden={!active} style={{ visibility: active ? "visible" : "hidden" }}>
      <h1 className="sr-only">
        {profile.name} — {identity.headline}. {identity.copy}
      </h1>

      {/* Supporting copy */}
      <div
        data-hero-copy
        className="absolute left-[max(5vw,var(--safe-l))] bottom-[calc(9vh+var(--safe-b))] max-w-[30rem] max-[900px]:portrait:left-[6vw] max-[900px]:portrait:right-[6vw] max-[900px]:portrait:bottom-[calc(15vh+var(--safe-b))]"
      >
        <p data-in className="label mb-4 flex items-center gap-3" style={{ opacity: 0 }}>
          <span className="inline-block h-px w-8 bg-accent" />
          {profile.coords}
        </p>
        <p
          data-in
          className="font-condensed text-[clamp(2.6rem,5.4vw,5.6rem)] font-extrabold uppercase leading-[0.86] tracking-[0.005em] text-paper"
          style={{ opacity: 0 }}
        >
          {identity.headline}
        </p>
        <p data-in className="mt-4 max-w-[22rem] text-[15px] leading-relaxed text-titanium/80" style={{ opacity: 0 }}>
          {identity.copy}
        </p>
        <button
          data-in
          data-hero-cta
          type="button"
          onClick={() => commands.work()}
          className="pointer-events-auto mt-6 inline-flex items-center gap-3 border border-line px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-paper transition-colors hover:border-accent hover:text-accent"
          style={{ opacity: 0 }}
        >
          View selected work
          <span aria-hidden>→</span>
        </button>
      </div>

      {/* Technical identity module */}
      {/* Outer: cursor parallax (written by the Stage). Inner: GSAP assembly. */}
      <div
        ref={identityRef}
        className="absolute right-[max(4.5vw,var(--safe-r))] top-[34vh] w-[17.5rem] max-[900px]:portrait:hidden"
      >
        <div data-identity className="origin-top" style={{ opacity: 0 }}>
          <IdentityModule year={year} />
        </div>
      </div>
      {/* Compact identity strip on portrait screens */}
      <div
        data-identity
        className="absolute left-[6vw] right-[6vw] top-[calc(var(--safe-t)+64px)] hidden max-[900px]:portrait:block"
        style={{ opacity: 0 }}
      >
        <div data-layer className="h-px w-full origin-left bg-line" style={{ opacity: 0 }} />
        <div data-layer className="mt-2 flex justify-between label" style={{ opacity: 0 }}>
          <span>{identity.role}</span>
          <span>{year}</span>
        </div>
      </div>

      {/* Scroll cue */}
      <div
        data-scroll-cue
        className="absolute bottom-[calc(3.2vh+var(--safe-b))] left-1/2 flex -translate-x-1/2 flex-col items-center gap-3"
        style={{ opacity: 0 }}
      >
        <span className="label text-[10px]">Scroll to explore</span>
        <span className="scroll-line" />
      </div>
    </div>
  );
}

function IdentityModule({ year }: { year: string }) {
  const rows: [string, string | null][] = [
    ["Name", profile.name],
    ["Role", identity.role],
    ["Focus", identity.specialization],
    ["Status", identity.availability],
    ["Year", year],
  ];
  return (
    <div className="hud tick-corners relative px-5 pb-5 pt-4">
      <div data-layer className="flex origin-left items-center justify-between border-b border-line pb-3" style={{ opacity: 0 }}>
        <span className="label text-paper/80">Identity / 01</span>
        <span className="flex items-center gap-2 label">
          <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_var(--accent)]" />
          Online
        </span>
      </div>
      <dl className="mt-3 space-y-2.5">
        {rows.map(([k, val]) => (
          <div data-layer key={k} className="grid grid-cols-[4.2rem_1fr] gap-3" style={{ opacity: 0 }}>
            <dt className="label pt-px">{k}</dt>
            <dd className="text-[13px] leading-snug text-paper/90">
              {val ?? (
                <span className="border border-dashed border-titanium/35 px-1.5 py-px font-mono text-[10.5px] text-titanium/60">
                  TODO: set availability
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div data-layer className="mt-4 border-t border-line pt-3" style={{ opacity: 0 }}>
        <p className="label mb-2">Stack</p>
        <ul className="flex flex-wrap gap-1.5">
          {identity.stack.map((s) => (
            <li key={s} className="border border-line px-2 py-0.5 font-mono text-[10.5px] text-titanium/85">
              {s}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
