export interface TimeRange {
  id: string;
  startMs: number;
  endMs: number;
}

export interface NarrationMarker {
  fileName: string;
  sourceUri: string;
  ranges: TimeRange[];
  updatedAt: number;
}

export function isValidTimeRange(range: TimeRange): boolean {
  return (
    Number.isFinite(range.startMs) &&
    Number.isFinite(range.endMs) &&
    range.startMs >= 0 &&
    range.endMs > range.startMs
  );
}

export function sortRanges(ranges: TimeRange[]): TimeRange[] {
  return [...ranges].sort((a, b) => a.startMs - b.startMs);
}

export function getTotalNarrationMs(ranges: TimeRange[]): number {
  return ranges.reduce((total, range) => total + (range.endMs - range.startMs), 0);
}