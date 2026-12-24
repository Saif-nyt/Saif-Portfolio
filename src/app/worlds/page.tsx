import type { Metadata } from "next";
import { WorldSelectionGrid } from "@/components/entry/EntryExperience";

export const metadata: Metadata = {
  title: "World Selection",
  description: "Choose an experience for the T. M. Saiful Islam portfolio.",
  robots: { index: false, follow: true },
};

export default function WorldsPage() {
  return (
    <div className="world-select-page">
      <header className="world-select-header world-select-header--standalone">
        <div className="world-select-brand">
          <span>SI</span>
          <div>
            <strong>T. M. SAIFUL ISLAM</strong>
            <p>Digital portfolio</p>
          </div>
        </div>
        <p className="world-select-coordinate">WORLD SELECT / 001</p>
      </header>

      <section className="world-select-page-main" aria-labelledby="world-select-page-title">
        <div className="world-select-intro">
          <p className="world-select-eyebrow">
            <span aria-hidden="true" />
            Choose an experience
          </p>
          <h1 id="world-select-page-title">Where should we explore next?</h1>
          <p>One portfolio. Multiple perspectives. Every available world shares the same work and contact system.</p>
        </div>
        <WorldSelectionGrid standalone />
      </section>
    </div>
  );
}
