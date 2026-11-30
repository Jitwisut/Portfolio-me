"use client";

import { projects } from "@/data/projects";
import { profile, socials } from "@/data/profile";
import { motion, useStage } from "@/lib/store";
import { commands } from "@/lib/commands";

const pad = (n: number) => String(n).padStart(2, "0");

const channels = [
  { label: "Email", handle: profile.email, href: `mailto:${profile.email}`, mail: true },
  ...socials.map((s) => ({ label: s.label, handle: s.handle, href: s.href, mail: false })),
].slice(0, 4);

/** Deep-space backdrop that fades in over the studio plate (behind the canvas). */
export function FinaleBackdrop() {
  return (
    <div
      data-finale-bg
      className="layer"
      style={{
        opacity: 0,
        background:
          "radial-gradient(60% 50% at 40% 40%, rgb(30 34 44 / 0.9), #05060a 70%), #05060a",
      }}
    />
  );
}

/** Star labels + closing contact block (above the canvas). */
export default function FinaleUI() {
  const state = useStage((s) => s.state);
  const inStars = state === "CONSTELLATION_IDLE";
  const atEnd = state === "END_IDLE";
  const finale = ["FINALE_ENTER", "CONSTELLATION_IDLE", "FINALE_OUTRO", "END_IDLE", "FINALE_EXIT"].includes(state);

  return (
    <div className="layer" style={{ visibility: finale ? "visible" : "hidden" }} aria-hidden={!finale}>
      {/* Constellation */}
      <div inert={!inStars}>
        <h2 className="sr-only">Selected work as a constellation — choose a star to open a project</h2>
        <div className="absolute left-[max(4.5vw,var(--safe-l))] top-[calc(var(--safe-t)+92px)] max-md:left-[5vw]">
          <p data-const-in className="label text-accent" style={{ opacity: 0 }}>
            {pad(projects.length)} projects · linked by shared technology
          </p>
          <p
            data-const-in
            className="mt-2 font-condensed text-[clamp(2rem,4vw,3.6rem)] font-extrabold uppercase leading-[0.9] text-paper"
            style={{ opacity: 0 }}
          >
            The constellation
          </p>
        </div>
        <ol>
          {projects.map((p, i) => (
            <li
              key={p.id}
              data-star-label
              className="absolute left-0 top-0 pointer-events-auto"
              style={{ opacity: 0, willChange: "transform" }}
            >
              <button
                type="button"
                onClick={() => commands.goto(i)}
                onPointerEnter={() => (motion.hover = i)}
                onPointerLeave={() => (motion.hover = -1)}
                onFocus={() => (motion.hover = i)}
                onBlur={() => (motion.hover = -1)}
                className="group -translate-y-1/2 translate-x-4 flex items-baseline gap-2 whitespace-nowrap py-2 pl-1 pr-2 text-left max-md:translate-x-3"
              >
                <span className="font-mono text-[10px] text-accent">{pad(i + 1)}</span>
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-titanium/75 transition-colors group-hover:text-paper group-focus-visible:text-paper max-md:hidden">
                  {p.title}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div
          data-const-in
          className="absolute bottom-[calc(4vh+var(--safe-b))] left-1/2 flex -translate-x-1/2 flex-col items-center gap-3"
          style={{ opacity: 0 }}
        >
          <span className="label text-[10px]">Scroll to continue</span>
          <span className="scroll-line" />
        </div>
      </div>

      {/* Closing shot: contact channels as holograms projected from the robot's palm */}
      <div inert={!atEnd}>
        <h2 className="sr-only">Let&apos;s build something together</h2>
        <ul aria-label="Contact channels">
          {channels.map((c, i) => (
            <li key={c.label} data-holo-slot className={`holo-slot holo-slot-${i}`}>
              <a
                data-holo-card
                data-end-cta={i === 0 ? "" : undefined}
                href={c.href}
                target={c.mail ? undefined : "_blank"}
                rel={c.mail ? undefined : "noreferrer"}
                onPointerEnter={() => (motion.hoverCard = i)}
                onPointerLeave={() => (motion.hoverCard = -1)}
                onFocus={() => (motion.hoverCard = i)}
                onBlur={() => (motion.hoverCard = -1)}
                onClick={(e) => {
                  if (!c.mail) return;
                  // The robot launches a flare first, then the mail app opens.
                  e.preventDefault();
                  commands.fireworks().then(() => (window.location.href = c.href));
                }}
                className={`holo-card tick-corners pointer-events-auto ${i === 0 ? "holo-card-main" : ""}`}
                style={{ opacity: 0 }}
              >
                <span className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-accent">Channel {pad(i + 1)}</span>
                  <span aria-hidden className="holo-dot" />
                </span>
                <span className="mt-1.5 block font-condensed text-[1.75rem] font-extrabold uppercase leading-none text-paper max-md:text-[1.35rem]">
                  {c.label}
                </span>
                <span className="mt-1.5 block truncate font-mono text-[12px] text-paper/85 max-md:text-[10.5px]">
                  {c.handle} <span aria-hidden>↗</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <div className="absolute bottom-[calc(3.5vh+var(--safe-b))] left-[max(6vw,var(--safe-l))] max-w-[26rem] max-[900px]:portrait:hidden">
          <p data-end-in className="label mb-2 flex items-center gap-3" style={{ opacity: 0 }}>
            <span className="inline-block h-px w-8 bg-accent" />
            End of reel — {pad(projects.length)} projects
          </p>
          <p data-end-in className="text-[14px] leading-relaxed text-titanium/80" style={{ opacity: 0 }}>
            Have something worth building? Pick a channel — or click me.
          </p>
        </div>
        <button
          data-end-in
          type="button"
          onClick={() => commands.home()}
          className="ctrl-btn pointer-events-auto absolute bottom-[calc(3.5vh+var(--safe-b))] right-[max(6vw,var(--safe-r))] !flex w-auto items-center gap-2 px-4 font-mono text-[11px] uppercase tracking-[0.16em] max-[900px]:portrait:!hidden"
          style={{ opacity: 0 }}
        >
          <span aria-hidden>↺</span> Replay
        </button>
      </div>
    </div>
  );
}
