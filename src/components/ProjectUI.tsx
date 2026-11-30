"use client";

import { projects } from "@/data/projects";
import { stage, useStage } from "@/lib/store";
import { commands } from "@/lib/commands";

const pad = (n: number) => String(n).padStart(2, "0");
const projectStates = ["PROJECT_ENTER", "PROJECT_IDLE", "PROJECT_SWITCH", "RETURN_TO_HERO", "FINALE_ENTER", "FINALE_EXIT"];

export default function ProjectUI() {
  const state = useStage((s) => s.state);
  const index = useStage((s) => s.index);
  const visible = projectStates.includes(state);
  const interactive = state === "PROJECT_IDLE" || state === "PROJECT_SWITCH";
  const p = projects[index];

  const links = [
    ["Live website", p.liveUrl],
    ["GitHub", p.githubUrl],
    ["Case study", p.caseStudyUrl],
  ].filter((l): l is [string, string] => !!l[1]);

  return (
    <div
      className="layer"
      style={{ visibility: visible ? "visible" : "hidden" }}
      inert={!interactive}
      aria-hidden={!visible}
    >
      {/* Slot: where the display lands. Measured by the Stage. */}
      <section
        data-meta
        aria-live="polite"
        aria-label="Project details"
        className="meta-panel hud tick-corners pointer-events-auto p-6 max-md:p-4"
      >
        <div key={p.id} className="flex min-h-0 flex-1 flex-col">
          {/* Content may be clipped on short screens; the link row below never is. */}
          <div className="min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(180deg,#000_calc(100%-28px),transparent)]">
          <div data-in className="flex items-center justify-between border-b border-line pb-3">
            <span className="label text-accent">{p.category}</span>
            <span className="label">{p.year ?? "Year —"}</span>
          </div>
          <h2
            data-in
            data-project-title
            tabIndex={-1}
            className="mt-4 font-condensed text-[clamp(2rem,3.1vw,3.4rem)] font-extrabold uppercase leading-[0.88] text-paper outline-none max-md:text-[1.9rem]"
          >
            {p.title}
          </h2>
          <p data-in className="mt-4 line-clamp-4 text-[14px] leading-relaxed text-titanium/85 max-md:line-clamp-3 max-md:text-[13px]">
            {p.description}
          </p>
          <dl className="mt-5 space-y-4 max-md:mt-4 max-md:space-y-3">
            <div data-in>
              <dt className="label mb-1.5">Role</dt>
              <dd className="text-[13px] leading-snug text-paper/90 max-md:text-[12.5px]">{p.role}</dd>
            </div>
            <div data-in>
              <dt className="label mb-2">Technology</dt>
              <dd>
                <ul className="flex flex-wrap gap-1.5">
                  {p.technologies.map((t) => (
                    <li key={t} className="border border-line px-2 py-0.5 font-mono text-[10.5px] text-titanium/85">
                      {t}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
            <div data-in className="max-md:hidden">
              <dt className="label mb-2">Key features</dt>
              <dd>
                <ul className="space-y-1">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2 text-[13px] text-paper/85">
                      <span aria-hidden className="mt-[0.55em] h-px w-2.5 flex-none bg-accent" />
                      {f}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
          </div>
          <div data-in className="flex flex-none flex-wrap gap-2 pt-5 max-md:pt-3">
            {links.map(([label, href]) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 border border-line px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-paper transition-colors hover:border-accent hover:text-accent"
              >
                {label} <span aria-hidden>↗</span>
              </a>
            ))}
            {!links.length && <span className="label">Private project — no public link</span>}
            <button
              type="button"
              onClick={() => stage.set({ panel: "details" })}
              className="inline-flex items-center gap-2 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-titanium/75 hover:text-accent"
            >
              Details +
            </button>
          </div>
        </div>
      </section>

      {/* Controls */}
      <nav data-controls aria-label="Project navigation" className="controls pointer-events-auto">
        <div data-in className="flex items-baseline gap-2 font-mono">
          <span className="font-condensed text-[2.4rem] font-extrabold leading-none text-paper">{pad(index + 1)}</span>
          <span className="text-[12px] text-titanium/60">/ {pad(projects.length)}</span>
        </div>
        <ol data-in className="flex items-center gap-1 max-md:hidden" aria-label="Project index">
          {projects.map((q, i) => (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => commands.goto(i)}
                aria-label={`${pad(i + 1)} ${q.title}`}
                aria-current={i === index ? "true" : undefined}
                className="group grid h-8 w-6 place-items-center"
              >
                <span
                  className={`block h-4 w-px transition-all duration-300 ${
                    i === index ? "h-6 bg-accent" : "bg-titanium/35 group-hover:bg-titanium"
                  }`}
                />
              </button>
            </li>
          ))}
        </ol>
        <div data-in className="flex items-center gap-2">
          <button type="button" onClick={() => commands.step(-1)} className="ctrl-btn" aria-label={index === 0 ? "Back to studio" : "Previous project"}>
            ←
          </button>
          <button
            type="button"
            onClick={() => commands.step(1)}
            className="ctrl-btn"
            aria-label={index === projects.length - 1 ? "Finale" : "Next project"}
          >
            →
          </button>
          <button type="button" onClick={() => stage.set({ panel: "index" })} className="ctrl-btn w-auto px-3 font-mono text-[10.5px] uppercase tracking-[0.14em]">
            Index
          </button>
        </div>
      </nav>
    </div>
  );
}
