export interface GridSize {
  cols: number;
  rows: number;
}

export const MAX_PIECES = 225;

/**
 * Pick columns and rows for an image of the given aspect ratio (width / height):
 * pieces close to square, and a piece count close to the target.
 */
export function gridFor(targetCount: number, aspect: number): GridSize {
  const n = Math.max(4, Math.min(MAX_PIECES, Math.round(targetCount)));
  let best: GridSize = { cols: 2, rows: 2 };
  let bestCost = Infinity;
  for (let cols = 2; cols <= 30; cols++) {
    const ideal = n / cols;
    for (const rows of [Math.floor(ideal), Math.ceil(ideal)]) {
      if (rows < 2 || cols * rows > MAX_PIECES) continue;
      const pieceAspect = (aspect * rows) / cols;
      const cost = Math.abs(Math.log(pieceAspect)) + 1.5 * Math.abs(Math.log((cols * rows) / n));
      if (cost < bestCost) {
        bestCost = cost;
        best = { cols, rows };
      }
    }
  }
  return best;
}
