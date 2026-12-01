"use client";

import React from "react";

/**
 * Skeleton: flat loading placeholder matching the RummyGo surface system.
 * Uses a subtle opacity pulse (flat tones, no gradients) and conveys structure
 * of the content about to arrive. Decorative motion is avoided otherwise.
 */
const Skeleton: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={`skeleton rounded-md ${className}`}
  />
);

/** A row of ranked-table skeleton rows used by leaderboard-style lists. */
export const SkeletonRows: React.FC<{ rows?: number; className?: string }> = ({
  rows = 6,
  className = "",
}) => (
  <div className={`space-y-2 ${className}`} role="status" aria-label="Loading content">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5"
      >
        <Skeleton className="h-5 w-6 shrink-0" />
        <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
        <Skeleton className="h-3.5 flex-1" />
        <Skeleton className="h-3.5 w-12 hidden sm:block" />
        <Skeleton className="h-3.5 w-12" />
      </div>
    ))}
  </div>
);

export default Skeleton;
