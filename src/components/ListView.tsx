"use client";

import { stage } from "@/lib/store";
import { hasWebGL } from "@/lib/useClient";
import { useClient } from "@/lib/useClient";
import { about, identity, profile, socials } from "@/data/profile";
import { projects } from "@/data/projects";

/**
 * Conventional, accessible browsing fallback: a normal scrolling document
 * with every project, link and section. Used when WebGL is unavailable, or
 * whenever a visitor chooses it.
 */
export default function ListView() {
  const canCinematic = useClient(hasWebGL, false);
  return (
    <div className="min-h-dvh bg-ink px-[6vw] pb-24 pt-[calc(var(--safe-t)+28px)] text-paper">
      <header className="flex items-center justify-between border-b border-line pb-5">
        <span className="font-condensed text-xl font-extrabold uppercase tracking-wide">{profile.name}</span>
        <nav aria-label="Primary">
          <ul className="flex gap-5 font-mono text-[11px] uppercase tracking-[0.16em] text-titanium/80">
            <li><a href="#work" className="hover:text-accent">Selected Work</a></li>
            <li><a href="#about" className="hover:text-accent">About</a></li>
            <li><a href="#contact" className="hover:text-accent">Contact</a></li>
            {canCinematic && (
              <li>
                <button type="button" className="uppercase hover:text-accent" onClick={() => stage.set({ mode: "cinematic" })}>
                  Cinematic view
                </button>
              </li>
            )}
          </ul>
        </nav>
      </header>
      <main id="main">
        <section className="py-16">
          <p className="label">{identity.role}</p>
          <h1 className="mt-3 font-condensed text-[clamp(3.5rem,12vw,10rem)] font-extrabold uppercase leading-[0.85]">{identity.wordmark}</h1>
          <p className="mt-4 font-condensed text-3xl font-bold uppercase text-titanium">{identity.headline}</p>
          <p className="mt-3 max-w-xl text-titanium/80">{identity.copy}</p>
        </section>
        <section id="work" aria-labelledby="work-h" className="border-t border-line pt-12">
          <h2 id="work-h" className="label text-paper/80">Selected Work</h2>
          <ol className="mt-8 grid gap-14">
            {projects.map((p, i) => (
              <li key={p.id} className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
                <div className="overflow-hidden border border-line bg-black/40">
                  {p.desktopPreview ? (
                    <picture>
                      {p.optimized && <source type="image/avif" srcSet={`${p.optimized}-960.avif 960w, ${p.optimized}-1920.avif 1920w`} sizes="(min-width: 768px) 55vw, 90vw" />}
                      {p.optimized && <source type="image/webp" srcSet={`${p.optimized}-960.webp 960w, ${p.optimized}-1920.webp 1920w`} sizes="(min-width: 768px) 55vw, 90vw" />}
                      <img src={p.desktopPreview} alt={`${p.title} — screenshot`} loading="lazy" decoding="async" className={`aspect-[16/9] w-full ${p.fit === "contain" ? "object-contain" : "object-cover object-top"}`} />
                    </picture>
                  ) : (
                    <div className="grid aspect-[16/9] place-items-center label">Preview pending</div>
                  )}
                </div>
                <div>
                  <p className="label text-accent">{String(i + 1).padStart(2, "0")} — {p.category}</p>
                  <h3 className="mt-2 font-condensed text-4xl font-extrabold uppercase leading-none">{p.title}</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-titanium/85">{p.description}</p>
                  <p className="mt-3 text-[13.5px] text-paper/85"><span className="label mr-2">Role</span>{p.role}</p>
                  <p className="mt-2 font-mono text-[12px] text-titanium/75">{p.technologies.join(" · ")}</p>
                  <ul className="mt-3 list-inside list-disc text-[13.5px] text-titanium/80">
                    {p.features.map((f) => <li key={f}>{f}</li>)}
                  </ul>
                  <p className="mt-4 flex flex-wrap gap-3 font-mono text-[12px] uppercase tracking-[0.12em]">
                    {p.liveUrl && <a className="underline underline-offset-4 hover:text-accent" href={p.liveUrl} target="_blank" rel="noreferrer">Live website ↗</a>}
                    {p.githubUrl && <a className="underline underline-offset-4 hover:text-accent" href={p.githubUrl} target="_blank" rel="noreferrer">GitHub ↗</a>}
                    {p.caseStudyUrl && <a className="underline underline-offset-4 hover:text-accent" href={p.caseStudyUrl} target="_blank" rel="noreferrer">Case study ↗</a>}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section id="about" aria-labelledby="about-h" className="mt-20 border-t border-line pt-12">
          <h2 id="about-h" className="label text-paper/80">About</h2>
          <p className="mt-6 max-w-3xl text-xl leading-relaxed">{about.lead}</p>
          {about.body.map((b) => <p key={b} className="mt-4 max-w-3xl text-titanium/80">{b}</p>)}
        </section>
        <section id="contact" aria-labelledby="contact-h" className="mt-20 border-t border-line pt-12">
          <h2 id="contact-h" className="label text-paper/80">Contact</h2>
          <a href={`mailto:${profile.email}`} className="mt-6 inline-block font-condensed text-4xl font-bold uppercase hover:text-accent">{profile.email}</a>
          <ul className="mt-6 flex flex-wrap gap-6 font-mono text-[12px] uppercase tracking-[0.14em]">
            {socials.map((s) => <li key={s.label}><a href={s.href} target="_blank" rel="noreferrer" className="hover:text-accent">{s.label} ↗</a></li>)}
          </ul>
        </section>
      </main>
    </div>
  );
}
