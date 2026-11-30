"use client";

import { useStage } from "@/lib/store";

export default function Loader() {
  const ready = useStage((s) => s.ready);
  const mode = useStage((s) => s.mode);
  if (mode === "list") return null;
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-ink transition-opacity duration-700"
      style={{ opacity: ready ? 0 : 1, pointerEvents: ready ? "none" : "auto" }}
      aria-hidden={ready}
      role="status"
    >
      <div className="w-[min(320px,70vw)]">
        <div className="flex items-center justify-between">
          <span className="label text-paper/80">The Digital Architect</span>
          <span className="label">Initialising</span>
        </div>
        <div className="mt-3 h-px bg-line">
          <div className="loader-bar" />
        </div>
      </div>
    </div>
  );
}
