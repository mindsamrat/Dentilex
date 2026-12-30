import type { TriMesh } from './mesh';

/** Naive surface nets: mesh the zero level of `field` (negative inside) on a regular grid. */
export function surfaceNets(
  field: (x: number, y: number, z: number) => number,
  min: [number, number, number], max: [number, number, number], step: number,
): TriMesh {
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / step) + 1);
  const [nx, ny, nz] = n, at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const val = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    val[at(i, j, k)] = field(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  const cell = new Int32Array(val.length).fill(-1), pos: number[] = [], idx: number[] = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corners.map(([a, b, c]) => val[at(i + a, j + b, k + c)]);
    const inside = v.filter((q) => q < 0).length;
    if (inside === 0 || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) {
      if (v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]), A = corners[a], B = corners[b];
      x += A[0] + t * (B[0] - A[0]); y += A[1] + t * (B[1] - A[1]); z += A[2] + t * (B[2] - A[2]); m++;
    }
    cell[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + x / m) * step, min[1] + (j + y / m) * step, min[2] + (k + z / m) * step);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = val[at(i, j, k)] < 0;
    if (o !== val[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !o);
    if (o !== val[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !o);
    if (o !== val[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !o);
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
}
