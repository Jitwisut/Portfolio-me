"use client";

import { useEffect, useRef } from "react";
import { stage, useStage, type PanelId } from "@/lib/store";
import { commands } from "@/lib/commands";
import { about, materials, milestones, profile, socials } from "@/data/profile";
import { projects } from "@/data/projects";

const titles: Record<PanelId, string> = {
  about: "About",
  contact: "Contact",
  index: "Selected Work",
  details: "Project details",
};

/**
 * About / Contact / Index / Details open as a technical sheet over the
 * stage. The scene stays where it is underneath; input to the stage is
 * paused while a panel is open.
 */
export default function Panels() {
  const panel = useStage((s) => s.panel);
  const sheet = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (panel) {
      lastFocus.current = document.activeElement as HTMLElement;
      sheet.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
      sheet.current?.querySelector("[data-scroll-region]")?.scrollTo(0, 0);
    } else {
      lastFocus.current?.focus?.({ preventScroll: true });
    }
  }, [panel]);

  const close = () => stage.set({ panel: null });
  const open = !!panel;

  return (
    <div className="fixed inset-0 z-40" style={{ pointerEvents: open ? "auto" : "none" }} inert={!open} aria-hidden={!open}>
      <div
        className="absolute inset-0 bg-ink/60 transition-opacity duration-500"
        style={{ opacity: open ? 1 : 0 }}
        onClick={close}
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={panel ? titles[panel] : undefined}
        className="hud absolute bottom-0 right-0 top-0 flex w-[min(560px,100vw)] flex-col border-y-0 border-r-0 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ transform: open ? "translateX(0)" : "translateX(104%)", background: "rgb(12 14 18 / 0.94)" }}
      >
        <div className="flex items-center justify-between border-b border-line px-8 pb-4 pt-[calc(var(--safe-t)+22px)] max-md:px-5">
          <span className="label text-accent">{panel ? titles[panel] : ""}</span>
          <button type="button" onClick={close} data-autofocus className="ctrl-btn h-9 min-w-9 font-mono text-[11px]" aria-label="Close panel">
            ✕
          </button>
        </div>
        <div data-scroll-region className="flex-1 overflow-y-auto overscroll-contain px-8 pb-[calc(var(--safe-b)+40px)] pt-8 max-md:px-5">
          {panel === "about" && <About />}
          {panel === "contact" && <Contact />}
          {panel === "index" && <Index />}
          {panel === "details" && <Details />}
          <button
            type="button"
            onClick={() => stage.set({ panel: null, mode: "list" })}
            className="label mt-12 underline decoration-line underline-offset-4 hover:text-paper"
          >
            Switch to accessible list view
          </button>
        </div>
      </div>
    </div>
  );
}

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="font-condensed text-[clamp(2.4rem,5vw,3.6rem)] font-extrabold uppercase leading-[0.9] text-paper">{children}</h2>
);

function About() {
  return (
    <div>
      <H>{profile.name}</H>
      <p className="mt-5 text-[17px] leading-relaxed text-paper/90">{about.lead}</p>
      {about.body.map((b) => (
        <p key={b} className="mt-4 text-[14.5px] leading-relaxed text-titanium/80">
          {b}
        </p>
      ))}
      <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-6">
        {about.facts.map((f) => (
          <div key={f.label}>
            <dt className="label">{f.label}</dt>
            <dd className="mt-1 text-[13.5px] text-paper/90">{f.value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="label mt-10 text-paper/80">Toolkit</h3>
      <div className="mt-4 space-y-4">
        {materials.map((m) => (
          <div key={m.group} className="grid grid-cols-[7.5rem_1fr] gap-4 border-t border-line pt-3 max-md:grid-cols-1 max-md:gap-2">
            <p className="label">{m.note}</p>
            <ul className="flex flex-wrap gap-1.5">
              {m.items.map((i) => (
                <li key={i} className="border border-line px-2 py-0.5 font-mono text-[11px] text-titanium/85">
                  {i}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <h3 className="label mt-10 text-paper/80">Path</h3>
      <ol className="mt-4 space-y-5 border-l border-line pl-5">
        {milestones.map((m) => (
          <li key={m.title} className="relative">
            <span aria-hidden className="absolute -left-[23.5px] top-1.5 h-2 w-2 rounded-full border border-accent bg-ink" />
            <p className="label">{m.when}</p>
            <p className="mt-1 text-[15px] text-paper">{m.title}</p>
            <p className="text-[13px] text-titanium/70">{m.place}</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-titanium/80">{m.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Contact() {
  return (
    <div>
      <H>Let&apos;s build something precise.</H>
      <a
        href={`mailto:${profile.email}`}
        className="mt-8 inline-flex items-center gap-3 border border-accent px-5 py-3 font-mono text-[12px] uppercase tracking-[0.14em] text-paper transition-colors hover:bg-accent hover:text-ink"
      >
        {profile.email} <span aria-hidden>↗</span>
      </a>
      <ul className="mt-10 divide-y divide-[var(--line)] border-y border-line">
        {socials.map((s) => (
          <li key={s.label}>
            <a href={s.href} target="_blank" rel="noreferrer" className="group flex items-center justify-between py-4">
              <span className="font-condensed text-[1.7rem] font-bold uppercase text-paper group-hover:text-accent">{s.label}</span>
              <span className="font-mono text-[12px] text-titanium/70">{s.handle} ↗</span>
            </a>
          </li>
        ))}
      </ul>
      <dl className="mt-8 grid grid-cols-2 gap-6">
        <div>
          <dt className="label">Location</dt>
          <dd className="mt-1 text-[13.5px] text-paper/90">{profile.location}</dd>
        </div>
        <div>
          <dt className="label">Coordinates</dt>
          <dd className="mt-1 font-mono text-[12.5px] text-paper/90">{profile.coords}</dd>
        </div>
      </dl>
    </div>
  );
}

function Index() {
  const index = useStage((s) => s.index);
  return (
    <ol className="divide-y divide-[var(--line)] border-y border-line">
      {projects.map((p, i) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => {
              stage.set({ panel: null });
              commands.goto(i);
            }}
            aria-current={i === index ? "true" : undefined}
            className="group grid w-full grid-cols-[2.5rem_1fr_auto] items-baseline gap-3 py-4 text-left"
          >
            <span className={`font-mono text-[12px] ${i === index ? "text-accent" : "text-titanium/50"}`}>{String(i + 1).padStart(2, "0")}</span>
            <span className="font-condensed text-[1.75rem] font-bold uppercase leading-none text-paper group-hover:text-accent">{p.title}</span>
            <span className="label max-md:hidden">{p.category}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Details() {
  const index = useStage((s) => s.index);
  const p = projects[index];
  const rows: [string, React.ReactNode][] = [
    ["Category", p.category],
    ["Year", p.year ?? "—"],
    ["Role", p.role],
    ["Technology", p.technologies.join(" · ")],
    ["Key features", p.features.join(" · ")],
  ];
  return (
    <div>
      <p className="label">{String(index + 1).padStart(2, "0")} / {String(projects.length).padStart(2, "0")}</p>
      <H>{p.title}</H>
      <p className="mt-5 text-[15px] leading-relaxed text-paper/90">{p.description}</p>
      <dl className="mt-8 space-y-4 border-t border-line pt-6">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-4 max-md:grid-cols-1 max-md:gap-1">
            <dt className="label">{k}</dt>
            <dd className="text-[13.5px] leading-relaxed text-paper/90">{v}</dd>
          </div>
        ))}
      </dl>
      {p.challenge && (
        <>
          <h3 className="label mt-8 text-paper/80">Challenge</h3>
          <p className="mt-2 text-[14px] leading-relaxed text-titanium/85">{p.challenge}</p>
        </>
      )}
      {p.solution && (
        <>
          <h3 className="label mt-6 text-paper/80">Approach</h3>
          <p className="mt-2 text-[14px] leading-relaxed text-titanium/85">{p.solution}</p>
        </>
      )}
      <div className="mt-8 flex flex-wrap gap-2">
        {[
          ["Live website", p.liveUrl],
          ["GitHub", p.githubUrl],
          ["Case study", p.caseStudyUrl],
        ]
          .filter((l): l is [string, string] => !!l[1])
          .map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noreferrer" className="border border-line px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] hover:border-accent hover:text-accent">
              {label} ↗
            </a>
          ))}
      </div>
    </div>
  );
}
