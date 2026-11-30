import Experience from "@/components/Experience";
import { projects } from "@/data/projects";
import { profile } from "@/data/profile";

export default function Home() {
  return (
    <>
      <Experience />
      <noscript>
        <main style={{ padding: "6vw", color: "#F4F4F4", background: "#090B0F", position: "relative", zIndex: 100 }}>
          <h1>{profile.name} — Creative Developer</h1>
          <ul>
            {projects.map((p) => (
              <li key={p.id}>
                <strong>{p.title}</strong> — {p.description}{" "}
                {p.liveUrl && <a href={p.liveUrl}>Live</a>} {p.githubUrl && <a href={p.githubUrl}>GitHub</a>}
              </li>
            ))}
          </ul>
          <p><a href={`mailto:${profile.email}`}>{profile.email}</a></p>
        </main>
      </noscript>
    </>
  );
}
