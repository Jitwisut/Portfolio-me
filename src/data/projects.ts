/**
 * Project configuration — the single place to edit portfolio content.
 *
 * The cinematic stage reads this list; adding, removing or reordering
 * entries never requires touching animation code.
 *
 * Rules for this file:
 * - Never invent facts. Leave a field `undefined` when it is unknown and
 *   the UI renders a clearly-labelled placeholder (or nothing).
 * - `draft: true` marks copy (category / features / role / challenge /
 *   solution) that was derived from the short project description and still
 *   needs the owner's review.
 *
 * Media:
 * - `desktopPreview` / `mobilePreview`: path to a screenshot in /public.
 *   If `optimized` is set, AVIF/WebP versions at `${optimized}-1920.*` and
 *   `${optimized}-960.*` are used (generate with `node scripts/optimize-images.mjs`).
 * - `previewVideo`: MP4 (H.264) path. Only the active project's video plays.
 * - `fit`: "contain" for screenshots that aren't widescreen (e.g. 4:3 desktop apps).
 */
export type Project = {
  id: string;
  title: string;
  category: string;
  description: string;
  role: string;
  technologies: string[];
  features: string[];
  /** TODO(owner): add the year each project was built. */
  year?: string;
  thumbnail?: string;
  previewVideo?: string;
  desktopPreview?: string;
  mobilePreview?: string;
  optimized?: string;
  fit?: "cover" | "contain";
  liveUrl?: string;
  githubUrl?: string;
  caseStudyUrl?: string;
  challenge?: string;
  solution?: string;
  draft?: boolean;
};

const img = (name: string) => ({
  desktopPreview: `/images/projects/${name}.png`,
  thumbnail: `/images/projects/tex/${name}.jpg`,
  optimized: `/images/projects/opt/${name}`,
});

export const projects: Project[] = [
  {
    id: "tic-tac-toe",
    title: "Tic-Tac-Toe",
    category: "Realtime web app",
    description:
      "Real-time multiplayer Tic-Tac-Toe platform featuring live spectating, robust concurrency control, and a Minimax-powered AI opponent.",
    role: "Full-stack developer — game server, realtime layer, AI opponent and UI.",
    technologies: ["Next.js", "Node.js", "PostgreSQL", "Minimax"],
    features: ["Real-time multiplayer", "Live spectating", "Concurrency control", "Minimax AI opponent"],
    challenge:
      "Two players and any number of spectators act on the same board at once; moves had to stay consistent even when requests raced each other.",
    solution:
      "Moves are validated and applied server-side against a versioned game state, then broadcast to every client, while an unbeatable Minimax search powers single-player mode.",
    ...img("tic-tac-toe"),
    liveUrl: "https://frontend-tic-tac-toe-pi.vercel.app/",
    draft: true,
  },
  {
    id: "money-tracker",
    title: "Money Tracker",
    category: "Web application · AI",
    description:
      "Full-stack expense platform with AI-powered slip scanning for automated logging, interactive dashboard summaries, and dynamic data filtering.",
    role: "Full-stack developer — API, data model, slip-scanning pipeline and dashboard.",
    technologies: ["Next.js", "ElysiaJS", "PostgreSQL", "AI OCR"],
    features: ["AI slip scanning", "Automated logging", "Dashboard summaries", "Dynamic filtering"],
    challenge:
      "Manual expense entry is the reason people abandon trackers; slips come in inconsistent formats from many different banks.",
    solution:
      "An AI step extracts amount, date and payee from uploaded slips so a transaction is logged in one action, with filters and summaries built on top.",
    ...img("money-tracker"),
    liveUrl: "https://money-tracker-omega-ten.vercel.app",
    draft: true,
  },
  {
    id: "restaurant-os",
    title: "Real-time Food Order",
    category: "Realtime POS system",
    description:
      "Interactive point-of-sale and ordering platform managing real-time table assignments, menu item tracking, and transaction finalization.",
    role: "Full-stack developer — realtime order flow, POS interface and backend.",
    technologies: ["Next.js", "ElysiaJS", "WebSocket", "PostgreSQL"],
    features: ["Real-time table assignments", "Menu item tracking", "Transaction finalization"],
    challenge:
      "Kitchen, floor staff and cashier all need the same live picture of every table without refreshing.",
    solution:
      "A WebSocket channel pushes table and order state to every screen, while PostgreSQL remains the single source of truth for finalized transactions.",
    ...img("restaurant-os"),
    liveUrl: "https://frontend-restaurant-six.vercel.app",
    draft: true,
  },
  {
    id: "tinza",
    title: "Tinza Random Voice Call",
    category: "Realtime communication",
    description:
      "P2P anonymous voice chat platform featuring real-time WebRTC communication, WebSocket signaling, and a dynamic matchmaking algorithm.",
    role: "Full-stack developer — signaling server, matchmaking and WebRTC client.",
    technologies: ["Next.js", "WebRTC", "WebSocket", "ElysiaJS", "PostgreSQL"],
    features: ["Anonymous P2P voice", "WebSocket signaling", "Dynamic matchmaking"],
    challenge:
      "Pairing strangers quickly and reliably while keeping audio peer-to-peer, across networks that disagree about NAT.",
    solution:
      "A WebSocket signaling service runs the matchmaking queue and relays offers and ICE candidates, then steps aside so audio flows directly between peers.",
    ...img("random-voice"),
    liveUrl: "https://tinza-demo.vercel.app",
    draft: true,
  },
  {
    id: "priya",
    title: "Priya Thai Massage",
    category: "Client website",
    description:
      "Luxury Thai massage sanctuary website with online booking, Resend email notifications, ICS calendar attachments, and immersive motion-driven storytelling — serving a premium spa in Domžale, Slovenia.",
    role: "Designer & developer — art direction, motion, booking flow, email.",
    technologies: ["Next.js", "Motion", "Resend", "ICS"],
    features: ["Online booking", "Email notifications", "ICS calendar attachments", "Motion-driven storytelling"],
    challenge:
      "A real business needed a site that feels as calm as the spa itself while still turning visitors into bookings.",
    solution:
      "Slow, restrained motion carries the story; bookings send a Resend confirmation with an ICS attachment so the appointment lands in the client's calendar.",
    ...img("priya-thai-massage"),
    liveUrl: "https://priyathaimassage.com",
    draft: true,
  },
  {
    id: "aegisface",
    title: "AegisFace AI",
    category: "AI · Biometrics",
    description:
      "High-security healthcare biometric system using DeepFace for 15-angle facial recognition.",
    role: "ML & backend developer — enrolment flow, recognition pipeline.",
    technologies: ["Python", "DeepFace", "TensorFlow / Keras", "OpenCV"],
    features: ["15-angle facial recognition", "Healthcare biometrics", "DeepFace embeddings"],
    challenge: "A single frontal photo is easy to fool and fails when patients turn their heads.",
    solution:
      "Enrolment captures fifteen angles per person, and matching runs DeepFace embeddings against the whole set for higher confidence.",
    ...img("deepface"),
    githubUrl: "https://github.com/Jitwisut/web-deepface",
    draft: true,
  },
  {
    id: "askyourdb",
    title: "AskYourDB",
    category: "AI developer tool",
    description: "AI-powered SQL assistant built with LangChain, FastAPI, and GPT-4o.",
    role: "Backend & AI developer — agent design, API.",
    technologies: ["Python", "FastAPI", "LangChain", "OpenAI API"],
    features: ["Natural-language questions", "Schema-aware SQL generation", "FastAPI service"],
    challenge:
      "Non-technical people need answers from data, but generated SQL must stay correct and safe to run.",
    solution:
      "A LangChain agent inspects the schema, drafts SQL with GPT-4o and executes it through a FastAPI service that returns both the query and the answer.",
    ...img("askyoudb"),
    githubUrl: "https://github.com/Jitwisut/AI-Driven-Data-Analytics",
    draft: true,
  },
  {
    id: "payment-detection",
    title: "Notification Payment Detection",
    category: "Payment system",
    description:
      "MVP PromptPay payment gateway that detects payment without bank API access: a Windows agent reads toast notifications and a LINE PC OCR watcher reads bank slip cards, both posting to a Node.js backend that matches pending payment intents and fires an HMAC-signed webhook back to the merchant.",
    role: "Full-stack & systems developer — agents, matching engine, webhooks.",
    technologies: ["Node.js", "C# / WPF", "OCR", "PromptPay", "HMAC Webhooks"],
    features: ["Toast-notification agent", "LINE PC OCR watcher", "Payment-intent matching", "HMAC-signed webhooks"],
    challenge:
      "Small merchants can't get bank API access, yet still need to know automatically that a transfer has arrived.",
    solution:
      "Desktop agents read bank notifications and slip cards, and the backend matches them to pending intents by exact amount, OCR time order or provider reference before signing a webhook.",
    ...img("notification-payment-detection"),
    draft: true,
  },
  {
    id: "wakaclock",
    title: "Wakaclock",
    category: "Developer tool",
    description:
      "Self-hosted WakaTime replacement written in Rust. Ditches file-extension guessing for tree-sitter AST detection, streams heartbeats through ClickHouse Materialized Views for zero app-level aggregation, and tracks AI-generated lines vs human keystrokes.",
    role: "Systems developer — Rust agent, ingestion, storage design, desktop app.",
    technologies: ["Rust", "ClickHouse", "Axum", "tree-sitter", "Tauri"],
    features: ["tree-sitter AST detection", "ClickHouse materialized views", "AI vs human line tracking"],
    challenge:
      "Coding-time trackers guess languages from file extensions and can't tell who actually wrote the code anymore.",
    solution:
      "tree-sitter parses the real syntax, heartbeats stream straight into ClickHouse materialized views, and edits are classified as AI-generated or typed by hand.",
    // TODO(owner): no screenshot yet — add desktopPreview to replace the placeholder.
    githubUrl: "https://github.com/Jitwisut/wakaclock",
    draft: true,
  },
  {
    id: "baccarat",
    title: "Baccarat Royale",
    category: "Desktop application",
    description:
      "A dynamic Windows desktop casino simulator featuring Baccarat and Tiger-Dragon, complete with virtual betting, live countdowns, and automated payouts.",
    role: "Desktop developer — game rules, round timer and payout engine.",
    technologies: ["C#", "Windows", "Desktop UI"],
    features: ["Baccarat & Tiger-Dragon", "Virtual betting", "Live countdowns", "Automated payouts"],
    challenge:
      "Two different card games share one betting table, timer and wallet, each with its own drawing and payout rules.",
    solution:
      "Game rules are isolated behind a common round lifecycle, so countdown, bet locking and payout run the same way for both games.",
    ...img("bacarat"),
    fit: "contain",
    githubUrl: "https://github.com/Jitwisut/Baccarat-windows-app",
    draft: true,
  },
];

/** Host shown in the browser address bar. */
export function addressOf(p: Project) {
  const url = p.liveUrl ?? p.githubUrl ?? p.caseStudyUrl;
  if (!url) return `local://${p.id}`;
  const u = new URL(url);
  return (u.host + u.pathname).replace(/\/$/, "");
}
