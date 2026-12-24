import type { Rect } from '../rooms/model';
import type { ExposureGrid } from '../simulation/exposure';

/**
 * Average exposure under any rectangle in constant time, using a summed-area table. Exposure is
 * treated as constant within each cell, and partly covered cells count in proportion.
 */
export class ExposureField {
  private readonly table: Float64Array;
  private readonly stride: number;

  constructor(private readonly grid: ExposureGrid) {
    const { columns, rows, minutes } = grid;
    this.stride = columns + 1;
    this.table = new Float64Array((columns + 1) * (rows + 1));
    for (let row = 0; row < rows; row++) {
      let line = 0;
      for (let column = 0; column < columns; column++) {
        line += minutes[row * columns + column] ?? 0;
        this.table[(row + 1) * this.stride + column + 1] = this.corner(column + 1, row) + line;
      }
    }
  }

  private corner(column: number, row: number): number {
    return this.table[row * this.stride + column] ?? 0;
  }

  /** Sum over the area from the origin to a point given in cells, interpolating inside cells. */
  private sumTo(x: number, y: number): number {
    const column = Math.min(Math.floor(x), this.grid.columns - 1);
    const row = Math.min(Math.floor(y), this.grid.rows - 1);
    const fx = x - column;
    const fy = y - row;
    return (
      this.corner(column, row) * (1 - fx) * (1 - fy) +
      this.corner(column + 1, row) * fx * (1 - fy) +
      this.corner(column, row + 1) * (1 - fx) * fy +
      this.corner(column + 1, row + 1) * fx * fy
    );
  }

  average(rect: Rect): number {
    const { columns, rows, cellWidth, cellDepth } = this.grid;
    const x0 = Math.max(0, rect.x / cellWidth);
    const y0 = Math.max(0, rect.y / cellDepth);
    const x1 = Math.min(columns, (rect.x + rect.width) / cellWidth);
    const y1 = Math.min(rows, (rect.y + rect.depth) / cellDepth);
    const area = (x1 - x0) * (y1 - y0);
    if (area <= 0) return 0;
    const sum = this.sumTo(x1, y1) - this.sumTo(x0, y1) - this.sumTo(x1, y0) + this.sumTo(x0, y0);
    // Rounding in the subtraction can leave a tiny negative number.
    return Math.max(0, sum / area);
  }
}
