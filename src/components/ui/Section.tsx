import type { ReactNode } from "react";

interface SectionProps {
  id?: string;
  children: ReactNode;
  className?: string;
  ariaLabelledBy?: string;
  /**
   * Surface atmosphere. "solid" keeps the page light, "scene" adds the
   * cinematic vertical veil, and the remaining tones alternate deep, cool,
   * warm and raised surfaces so consecutive sections never read as one flat
   * colour.
   */
  tone?: "solid" | "scene" | "panel" | "deep" | "warm" | "cool";
  as?: "section" | "div" | "article";
}

export function Section({
  id,
  children,
  className = "",
  ariaLabelledBy,
  tone = "solid",
  as: Tag = "section",
}: SectionProps) {
  const toneClass =
    tone === "scene"
      ? "relative section-surface section-scene scene-veil"
      : tone === "panel"
        ? "relative section-surface section-panel"
        : tone === "deep"
          ? "relative section-surface section-deep"
          : tone === "warm"
            ? "relative section-surface section-warm"
            : tone === "cool"
              ? "relative section-surface section-cool"
              : "relative section-surface section-solid";

  return (
    <Tag
      id={id}
      aria-labelledby={ariaLabelledBy}
      className={`${toneClass} overflow-hidden ${className}`}
    >
      {children}
    </Tag>
  );
}

interface SectionHeadingProps {
  id: string;
  eyebrow?: string;
  title: ReactNode;
  lead?: string;
  align?: "left" | "center";
  className?: string;
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  lead,
  align = "left",
  className = "",
}: SectionHeadingProps) {
  const alignment = align === "center" ? "text-center mx-auto items-center" : "text-left items-start";

  return (
    <div className={`flex flex-col gap-5 ${alignment} ${className}`}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 id={id} className="text-3xl leading-[1.08] sm:text-4xl md:text-5xl">
        {title}
      </h2>
      {lead ? (
        <p className="max-w-2xl text-base leading-relaxed text-dim sm:text-lg">{lead}</p>
      ) : null}
    </div>
  );
}
