/**
 * The height a batch of new rows adds to the bottom-anchored feed. Every row
 * already on screen must glide up by exactly this distance, and every new row
 * starts below its resting place by the same amount.
 */
export function measureFlowBatch(rows: HTMLElement[]): number {
  return rows.reduce(
    (sum, row) => sum + row.getBoundingClientRect().height,
    0,
  );
}

/**
 * The stack is bottom-anchored. Each row moves by the sum of the height
 * changes below it, so absorb that sum into its current animation offset.
 */
export function remainingOffsetsAfterRowResize(
  remainingOffsets: number[],
  heightDeltas: number[],
): number[] {
  let shift = 0;
  return remainingOffsets.map((offset, index) => {
    const adjusted = offset + shift;
    shift += heightDeltas[index] ?? 0;
    return adjusted;
  });
}
