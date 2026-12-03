/**
 * Stat values are rendered at their final value on the server and in the
 * browser. Counting from zero after hydration showed a wrong number and
 * re-rendered the hero on every frame, so the value is now static.
 */
export function CountUp({ value, className = "" }: { value: string; className?: string }) {
  return <span className={className}>{value}</span>;
}
