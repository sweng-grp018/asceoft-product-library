import type { Match } from "@/lib/api";

export type MatchStatusKey = "manual" | "matched" | "unknown";

export const MATCH_STATUS_META: Record<
  MatchStatusKey,
  { label: string; pill: string; dot: string; boxBorder: string; boxBadge: string }
> = {
  manual: {
    label: "Manually set",
    pill: "bg-status-processing-bg text-status-processing-fg",
    dot: "bg-status-processing-dot",
    boxBorder: "border-status-processing-dot",
    boxBadge: "bg-status-processing-fg text-white",
  },
  matched: {
    label: "Matched",
    pill: "bg-status-ready-bg text-status-ready-fg",
    dot: "bg-status-ready-dot",
    boxBorder: "border-status-ready-dot",
    boxBadge: "bg-status-ready-fg text-white",
  },
  unknown: {
    label: "Unknown",
    pill: "bg-notice-bg text-notice-fg",
    dot: "bg-notice-dot",
    boxBorder: "border-notice-dot",
    boxBadge: "bg-notice-fg text-white",
  },
};

export function getMatchStatus(match: Pick<Match, "productId" | "manuallySet">): MatchStatusKey {
  if (match.manuallySet) return "manual";
  if (match.productId) return "matched";
  return "unknown";
}

export function summarizeMatches(matches: Pick<Match, "productId" | "manuallySet">[]) {
  let matched = 0;
  let manual = 0;
  let unknown = 0;
  for (const match of matches) {
    const status = getMatchStatus(match);
    if (status === "manual") manual++;
    else if (status === "matched") matched++;
    else unknown++;
  }
  return { total: matches.length, matched, manual, unknown };
}

export function parseBoundingBox(box: number[]): [number, number, number, number] | null {
  if (
    box.length !== 4 ||
    !box.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    return null;
  }
  const [x1, y1, x2, y2] = box;
  if (x2 <= x1 || y2 <= y1) return null;
  return [x1, y1, x2, y2];
}

export function formatSimilarity(score: number | null): string | null {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  return score.toFixed(2);
}
