/**
 * Reading-progress hairline. The scale is driven by a CSS scroll timeline
 * (compositor only); there is no React scroll subscription and no spring.
 */
export function ScrollProgress() {
  return <div className="scroll-progress" aria-hidden="true" />;
}
