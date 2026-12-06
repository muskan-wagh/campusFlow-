import type { CSSProperties } from "react";

export function Skeleton({ width = "100%", height = 14, radius, style }: { width?: number | string; height?: number | string; radius?: number | string; style?: CSSProperties }) {
  return (
    <span
      className="skeleton"
      aria-hidden="true"
      style={{ display: "block", width, height, borderRadius: radius, ...style }}
    />
  );
}

export function SkeletonText({ lines = 3, width = "100%" }: { lines?: number; width?: number | string }) {
  return (
    <span style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-hidden="true">
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton key={index} width={index === lines - 1 ? `${typeof width === "number" ? width * 0.6 : "60%"}` : width} height={12} />
      ))}
    </span>
  );
}

/** Card-shaped placeholder for lists while data loads. */
export function SkeletonCard() {
  return (
    <div className="card card-pad" aria-hidden="true">
      <Skeleton width="40%" height={16} />
      <div style={{ marginTop: 14 }}>
        <SkeletonText lines={3} />
      </div>
    </div>
  );
}

/** Table-shaped placeholder matching the data-table density. */
export function SkeletonTable({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="card table-wrap" aria-hidden="true">
      <table className="data-table">
        <tbody>
          {Array.from({ length: rows }).map((_, row) => (
            <tr key={row}>
              {Array.from({ length: columns }).map((_, col) => (
                <td key={col}>
                  <Skeleton width={col === 0 ? "70%" : "50%"} height={13} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Page-level skeleton for initial loads. */
export function PageSkeleton() {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading page">
      <div>
        <Skeleton width={180} height={26} />
        <div style={{ marginTop: 10 }}>
          <Skeleton width={320} height={14} />
        </div>
      </div>
      <div className="stat-grid">
        {Array.from({ length: 4 }).map((_, index) => (
          <div className="card card-pad" key={index} aria-hidden="true">
            <Skeleton width="55%" height={12} />
            <div style={{ marginTop: 12 }}>
              <Skeleton width="40%" height={24} />
            </div>
          </div>
        ))}
      </div>
      <SkeletonTable rows={5} columns={4} />
    </div>
  );
}
