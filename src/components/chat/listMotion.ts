import type { ChatConfig } from "~/config/chatUrlParams";

/**
 * The animation modes that own the whole feed rather than a single row.
 *
 * All four stack from the bottom, so a new message can open space instead of
 * pushing the feed down in one jump: `fade` and `flow` glide every existing row,
 * `reveal` grows the new row from zero height, and `track` moves one wrapper
 * holding every row.
 */
export const LIST_MOTION_MODES = [
  "fade",
  "flow",
  "reveal",
  "track",
  "slide",
  "slide-right",
] as const;
export type ListMotionMode = (typeof LIST_MOTION_MODES)[number];

/** Modes where the rows above a new message glide to their new position. */
export function usesRowShift(mode: ListMotionMode | null): boolean {
  return (
    mode === "fade" ||
    mode === "flow" ||
    mode === "slide" ||
    mode === "slide-right"
  );
}

/** Horizontal start offset of a row's entrance, in CSS pixels. */
export function getSlideEntryOffset(mode: string): number {
  if (mode === "slide") return -30;
  if (mode === "slide-right") return 30;
  return 0;
}

type ListMotionConfig = Pick<
  ChatConfig,
  "animation" | "horizontal" | "reverseLineOrder"
>;

/**
 * Horizontal reels and newest-first layouts keep their own ordering, so a
 * bottom-anchored motion mode would fight the layout contract. They fall back
 * to the row-based behavior of the configured mode.
 */
export function getListMotionMode(
  config: ListMotionConfig | null,
): ListMotionMode | null {
  if (!config || config.horizontal || config.reverseLineOrder) return null;
  return LIST_MOTION_MODES.includes(config.animation as ListMotionMode)
    ? (config.animation as ListMotionMode)
    : null;
}
