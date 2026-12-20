/**
 * Chapter marker shown in the 2D journey (quick mode, home page only).
 * Hidden by default via CSS so the server-rendered fallback looks identical
 * outside the journey experience.
 */
export function JourneyWaypoint({
  number,
  title,
  note,
}: {
  number: string;
  title: string;
  note: string;
}) {
  return (
    <div className="journey-waypoint" aria-hidden="true">
      <span className="journey-waypoint-index">{number}</span>
      <span className="journey-waypoint-title">{title}</span>
      <span className="journey-waypoint-rule" />
      <span className="journey-waypoint-note">{note}</span>
    </div>
  );
}
