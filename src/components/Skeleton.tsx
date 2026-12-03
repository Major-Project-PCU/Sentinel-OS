import type { CSSProperties } from "react";

interface SkeletonProps {
  /** CSS width, e.g. "64px" or "40%". */
  width?: string;
  height?: string;
  className?: string;
}

/**
 * A shimmering placeholder shown while the first reading loads. Hidden from
 * screen readers; the surrounding region should say it is loading.
 */
export function Skeleton({ width = "4em", height = "0.9em", className }: SkeletonProps) {
  const style: CSSProperties = { width, height };
  return <span className={className ? `skeleton ${className}` : "skeleton"} style={style} aria-hidden />;
}

/** Placeholder rows for a table that has not loaded yet. */
export function SkeletonRows({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <tbody aria-hidden className="skeleton-rows">
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r}>
          {Array.from({ length: columns }, (_, c) => (
            <td key={c}>
              <Skeleton width={c === 0 ? `${55 + ((r * 17) % 35)}%` : "60%"} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}
