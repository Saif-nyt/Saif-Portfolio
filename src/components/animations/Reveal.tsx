import type { CSSProperties, ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  once?: boolean;
}

/**
 * Content is visible by default and animates once, immediately, in CSS.
 * Nothing waits for an IntersectionObserver, so sections below the fold are
 * already painted and never flash empty when they scroll into view.
 */
export function Reveal({
  children,
  className = "",
  delay = 0,
  y = 18,
}: RevealProps) {
  const style = {
    "--reveal-delay": Math.round(delay * 1000) + "ms",
    "--reveal-y": y + "px",
  } as CSSProperties;

  return (
    <div data-reveal className={className} style={style}>
      {children}
    </div>
  );
}

interface StaggerProps {
  children: ReactNode;
  className?: string;
  stagger?: number;
  startDelay?: number;
}

export function Stagger({ children, className = "" }: StaggerProps) {
  return <div className={"stagger " + className}>{children}</div>;
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div data-reveal className={className}>
      {children}
    </div>
  );
}
