/** Shown when a refresh failed but earlier data is still on screen. */
export function StaleNotice({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="stale-notice" role="status">
      Live updates paused. {error} Showing the last reading; it will update when the next refresh works.
    </p>
  );
}
