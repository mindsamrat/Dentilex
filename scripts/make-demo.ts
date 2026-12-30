/**
 * Writes the synthetic demo case: two full arches in occlusion, lower first molar (FDI 46)
 * prepared for a crown with a chamfer margin. No patient data is involved.
 */
import { writeFileSync } from 'node:fs';
import { surfaceNets } from '../src/core/surfaceNets';
import { toothField, toothFor } from '../src/core/tooth';
import type { ToothShape } from '../src/core/tooth';
import type { TriMesh } from '../src/core/mesh';

const STEP = 0.24, PREP = 46;
interface Placed { fdi: number; t: ToothShape; x: number; y: number; c: number; s: number; z: number }

/** Teeth side by side along the parabola y = -k x^2 (x < 0 is the patient's right). */
function layOut(upper: boolean, k: number): Placed[] {
  const out: Placed[] = [];
  for (const side of [-1, 1]) {
    let x = 0;
    const walk = (len: number) => { for (let i = 0; i < 40; i++) x += len / 40 / Math.hypot(1, 2 * k * x); };
    for (let p = 1; p <= 7; p++) {
      const fdi = (upper ? (side < 0 ? 10 : 20) : side < 0 ? 40 : 30) + p, t = toothFor(fdi);
      walk(t.md / 2);
      const px = side * x, slope = -2 * k * px, l = Math.hypot(1, slope);
      out.push({ fdi, t: { ...t, md: t.md * 1.005 }, x: px, y: -k * x * x, c: 1 / l, s: slope / l, z: 0 });
      walk(t.md / 2);
    }
  }
  return out;
}
const local = (p: Placed, x: number, y: number) => {
  const dx = x - p.x, dy = y - p.y;
  return [dx * p.c + dy * p.s, -dx * p.s + dy * p.c];
};
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

function prepField(t: ToothShape, x: number, y: number, z: number): number {
  const a = t.md / 2, b = t.bl / 2, margin = 0.9 + 0.35 * (x / a) ** 2, height = 5.1;
  const oval = (rx: number, ry: number) => ((Math.abs(x / rx) ** 2.5 + Math.abs(y / ry) ** 2.5) ** 0.4 - 1) * Math.min(rx, ry);
  const root = smax(oval(a * 0.86, b * 0.88), z - margin, 0.25);
  const lean = Math.max(z, 0) * Math.tan((7 * Math.PI) / 180);
  const stump = smax(oval(a * 0.86 - 0.95 - lean, b * 0.88 - 0.95 - lean), z - height + 0.35 * Math.exp(-((y / 1.6) ** 2)), 0.9);
  return smin(root, stump, 0.5);
}

function arch(teeth: Placed[], k: number, prep?: number): TriMesh {
  const half = 29, back = 47;
  const field = (x: number, y: number, z: number) => {
    // Distance to the arch curve, by a few Newton steps on the closest parameter.
    let q = Math.abs(x);
    for (let i = 0; i < 12; i++) {
      const g = q - Math.abs(x) + 2 * k * q * (k * q * q + y), h = 1 + 6 * k * k * q * q + 2 * k * y;
      q = Math.max(0, q - g / Math.max(h, 0.6));
    }
    const d = Math.hypot(Math.abs(x) - q, y + k * q * q), end = -y - back + 4;
    let f = 1e3, scallop = 0;
    for (const p of teeth) {
      const [lx, ly] = local(p, x, y);
      if (Math.abs(lx) > p.t.md || Math.abs(ly) > p.t.bl) continue;
      f = Math.min(f, p.fdi === prep ? prepField(p.t, lx, ly, z) : toothField(p.t, lx, ly, z - p.z));
      scallop = Math.max(scallop, (p.fdi === prep ? 0.25 : 1) * Math.exp(-((lx / (p.t.md * 0.33)) ** 2)));
    }
    const ridge = 1.35 - 1.25 * scallop, r = 6.4;
    const gum = Math.hypot(Math.max(d - 3.4, 0), Math.max(z - ridge + 2.6, 0)) - 2.6;
    const body = smax(smax(gum, end, 2), d - r, 2);
    // A shallow crevice next to the prepared tooth, as retraction cord would leave.
    const pre = teeth.find((p) => p.fdi === prep);
    let tissue = body;
    if (pre) {
      const [lx, ly] = local(pre, x, y);
      const o = ((Math.abs(lx / (pre.t.md / 2)) ** 2.5 + Math.abs(ly / (pre.t.bl / 2)) ** 2.5) ** 0.4 - 1) * 5;
      tissue = smax(body, -Math.max(o - 0.1, -(z + 0.6)), 0.4);
    }
    return Math.max(smin(tissue, f, prep && f > -0.3 && pre && Math.hypot(x - pre.x, y - pre.y) < 7.5 ? 0.05 : 0.45), -8 - z);
  };
  const mesh = surfaceNets(field, [-half - 6, -back - 4, -8.6], [half + 6, 9, 10.6], STEP);
  // Open the bottom, as in a real intraoral scan.
  const keep: number[] = [], map = new Map<number, number>(), pos: number[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const tri = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]];
    if (tri.some((v) => mesh.positions[v * 3 + 2] < -6)) continue;
    for (const v of tri) {
      if (!map.has(v)) { map.set(v, pos.length / 3); pos.push(...mesh.positions.subarray(v * 3, v * 3 + 3)); }
      keep.push(map.get(v)!);
    }
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(keep) };
}

function toPLY(m: TriMesh): Buffer {
  const nv = m.positions.length / 3, nf = m.indices.length / 3;
  const head = Buffer.from(`ply\nformat binary_little_endian 1.0\ncomment Dentilex synthetic demo, mm\nelement vertex ${nv}\nproperty float x\nproperty float y\nproperty float z\nelement face ${nf}\nproperty list uchar int vertex_indices\nend_header\n`);
  const body = Buffer.alloc(nv * 12 + nf * 13);
  let o = 0;
  for (const v of m.positions) o = body.writeFloatLE(v, o);
  for (let f = 0; f < nf; f++) {
    o = body.writeUInt8(3, o);
    for (let c = 0; c < 3; c++) o = body.writeInt32LE(m.indices[f * 3 + c], o);
  }
  return Buffer.concat([head, body]);
}

const KL = 0.062, KU = 0.055;
const lower = layOut(false, KL);
// The upper arch is built like a lower one, then turned over; teeth are matched to the bite one by one.
const upper = layOut(true, KU).map((p) => ({ ...p, y: p.y + 2.1 }));
const surface = (teeth: Placed[], x: number, y: number) => {
  let best = -Infinity;
  for (const p of teeth) {
    const [lx, ly] = local(p, x, y);
    if (Math.abs(lx) > p.t.md / 2 || Math.abs(ly) > p.t.bl / 2) continue;
    for (let z = 10; z > 3; z -= 0.06) if (toothField(p.t, lx, ly, z - p.z) < 0) { best = Math.max(best, z); break; }
  }
  return best;
};
const BITE = 13.9;
for (const p of upper) {
  let gap = Infinity;
  for (let x = -7; x <= 7; x += 0.3) for (let y = -7; y <= 7; y += 0.3) {
    const u = surface([p], p.x + x, p.y + y), l = surface(lower, p.x + x, p.y + y);
    if (u > 0 && l > 0) gap = Math.min(gap, BITE - u - l);
  }
  p.z = gap < 9 ? Math.max(-2.5, Math.min(2.5, gap - 0.04)) : 0;
}
// `make-demo.ts lower` or `upper` builds one jaw, so that the two can run side by side.
const only = process.argv[2];
function save(name: string, m: TriMesh) {
  const b = toPLY(m);
  writeFileSync(new URL(`../public/demo/${name}.ply`, import.meta.url), b);
  console.log(name, m.indices.length / 3, 'triangles', (b.length / 1e6).toFixed(1), 'MB');
}
if (only !== 'upper') save('lower', arch(lower, KL, PREP));
if (only !== 'lower') {
  const m = arch(upper.map((p) => ({ ...p, y: p.y - 2.1 })), KU);
  for (let i = 0; i < m.positions.length; i += 3) {
    m.positions[i + 1] += 2.1;
    m.positions[i + 2] = BITE - m.positions[i + 2];
  }
  for (let i = 0; i < m.indices.length; i += 3) {
    const t = m.indices[i]; m.indices[i] = m.indices[i + 1]; m.indices[i + 1] = t;
  }
  save('upper', m);
}
const p46 = lower.find((p) => p.fdi === PREP)!;
console.log('prep centre', p46.x.toFixed(2), p46.y.toFixed(2), 'upper z', upper.map((p) => p.z.toFixed(2)).join(' '));
