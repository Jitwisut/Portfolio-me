"use client";

import { stage, useStage, type PanelId } from "@/lib/store";
import { commands } from "@/lib/commands";
import { profile } from "@/data/profile";

export default function Nav() {
  const state = useStage((s) => s.state);
  const panel = useStage((s) => s.panel);
  const mode = useStage((s) => s.mode);
  const inHero = state === "HERO_IDLE";

  const open = (id: PanelId) => stage.set({ panel: panel === id ? null : id });
  const items: { label: string; short: string; on: () => void; current: boolean }[] = [
    {
      label: "Home",
      short: "Home",
      on: () => {
        stage.set({ panel: null });
        commands.home();
      },
      current: inHero && !panel,
    },
    {
      label: "Selected Work",
      short: "Work",
      on: () => (inHero ? (stage.set({ panel: null }), commands.work()) : open("index")),
      current: !inHero && (!panel || panel === "index" || panel === "details"),
    },
    { label: "About", short: "About", on: () => open("about"), current: panel === "about" },
    { label: "Contact", short: "Contact", on: () => open("contact"), current: panel === "contact" },
  ];

  if (mode === "list") return null;

  return (
    <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between px-[max(4.5vw,var(--safe-l))] pt-[calc(var(--safe-t)+22px)] max-md:px-[4vw] max-md:pt-[calc(var(--safe-t)+16px)]">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          items[0].on();
        }}
        data-nav-item
        className="flex items-center gap-3"
        aria-label={`${profile.name} — home`}
        style={{ opacity: 0 }}
      >
        <span className="grid h-8 w-8 place-items-center border border-titanium/40 font-condensed text-[15px] font-extrabold tracking-wide text-paper">
          JT
        </span>
        <span className="label hidden text-paper/75 md:inline">The Digital Architect</span>
      </a>
      <nav aria-label="Primary">
        <ul className="flex items-center gap-7 max-md:gap-4">
          {items.map((it) => (
            <li key={it.label} data-nav-item style={{ opacity: 0 }}>
              <button
                type="button"
                onClick={it.on}
                aria-current={it.current ? "page" : undefined}
                className={`group relative py-2 font-mono text-[11px] uppercase tracking-[0.16em] transition-colors max-md:text-[10px] ${
                  it.current ? "text-paper" : "text-titanium/60 hover:text-paper"
                }`}
              >
                <span className="md:hidden">{it.short}</span>
                <span className="max-md:hidden">{it.label}</span>
                <span
                  aria-hidden
                  className={`absolute -bottom-0.5 left-0 h-px bg-accent transition-all duration-500 ${it.current ? "w-full" : "w-0 group-hover:w-full"}`}
                />
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
