import type { ReactNode } from "react";
import { Reveal } from "@/components/animations/Reveal";

interface PageHeroProps {
  eyebrow: string;
  title: ReactNode;
  lead?: string;
  children?: ReactNode;
}

/** Shared cinematic intro for interior routes. */
export function PageHero({ eyebrow, title, lead, children }: PageHeroProps) {
  return (
    <section className="relative overflow-hidden border-b border-line">
      {/* Left-to-right pool of page background: interior copy runs down the
          left, so it keeps full contrast while the scene stays open on the
          right. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-[linear-gradient(100deg,var(--bg)_0%,color-mix(in_srgb,var(--bg)_84%,transparent)_36%,transparent_64%)] opacity-85"
      />
      <div className="shell relative z-10 flex flex-col gap-6 pb-16 pt-32 md:pb-20 md:pt-44">
        <Reveal>
          <p className="eyebrow">{eyebrow}</p>
        </Reveal>
        <Reveal delay={0.08}>
          <h1 className="type-page max-w-4xl">{title}</h1>
        </Reveal>
        {lead ? (
          <Reveal delay={0.16}>
            <p className="max-w-2xl type-lead">{lead}</p>
          </Reveal>
        ) : null}
        {children}
      </div>
    </section>
  );
}
