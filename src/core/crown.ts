import { Matrix4, Vector3 } from 'three';
import { crop, isWatertight, MeshQuery, toGeometry, volume } from './mesh';
import type { TriMesh } from './mesh';
import { toothFor, toothPoint } from './tooth';
import type { ToothShape } from './tooth';

export interface CrownParams {
  /** Space for cement, and how far above the margin it starts. */
  cementGap: number;
  sealBand: number;
  minThickness: number;
  enforceThickness: boolean;
  /** Clearance to opposing and neighbouring teeth; negative means a slight overlap. */
  occlusalGap: number;
  proximalGap: number;
  adaptOcclusion: boolean;
  adaptNeighbours: boolean;
  /** Changes on top of the automatic fit: factors, mm and degrees. */
  width: number;
  depth: number;
  height: number;
  shiftX: number;
  shiftY: number;
  rotation: number;
}
export const DEFAULTS: CrownParams = {
  cementGap: 0.05, sealBand: 1, minThickness: 1, enforceThickness: true,
  occlusalGap: 0, proximalGap: 0, adaptOcclusion: true, adaptNeighbours: true,
  width: 1, depth: 1, height: 1, shiftX: 0, shiftY: 0, rotation: 0,
};

export const NU = 168, NV = 84, NI = 130;
/** Outer grid vertices including the margin ring and the pole. */
export const OUTER = NU * NV + 1;
/** Closer to the margin than this, a crown is thin by design. */
export const EDGE = 1.2;

export interface CrownContext {
  /** Crown frame -> scan coordinates. */
  frame: Matrix4;
  prep: MeshQuery;
  neighbours: MeshQuery;
  antagonist: MeshQuery | null;
  /** Margin sampled at NU equal angles, crown frame. */
  margin: Vector3[];
  tooth: ToothShape;
  undercutArea: number;
}
export interface Crown {
  /** Watertight solid in the crown frame: outer vertices first, then the fitting surface. */
  mesh: TriMesh;
  inner: MeshQuery;
  fit: { width: number; depth: number; height: number; shiftX: number; shiftY: number };
}
export interface CrownReport {
  watertight: boolean;
  minThickness: number;
  /** Clearance between the fitting surface and the preparation. */
  minGap: number;
  meanGap: number;
  /** Smallest signed distance to the opposing / neighbouring teeth. */
  occlusal: number | null;
  mesialDistal: [number | null, number | null];
  undercutArea: number;
  volume: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Margin as one point per angle around the frame's z axis. */
export function sampleMargin(local: Vector3[]): Vector3[] {
  const pts = local.slice();
  let area = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p.x * q.y - q.x * p.y; });
  if (area < 0) pts.reverse();
  const out: Vector3[] = [];
  for (let k = 0; k < NU; k++) {
    const phi = (k / NU) * 2 * Math.PI, dx = Math.cos(phi), dy = Math.sin(phi);
    let hits = 0;
    const found = new Vector3();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const a = dx * p.y - dy * p.x, b = dx * q.y - dy * q.x;
      if (a < 0 === b < 0) continue;
      const t = a / (a - b), x = p.x + t * (q.x - p.x), y = p.y + t * (q.y - p.y);
      if (x * dx + y * dy <= 0) continue;
      hits++;
      found.set(x, y, p.z + t * (q.z - p.z));
    }
    if (hits !== 1) throw new Error('The margin line folds over itself along this insertion direction. Move the points or change the direction.');
    out.push(found);
  }
  return out;
}

export function prepareContext(
  jaw: TriMesh, antagonist: TriMesh | null, loop: Vector3[], frame: Matrix4, fdi: number,
): CrownContext {
  const inverse = frame.clone().invert();
  const centre = new Vector3().setFromMatrixPosition(frame);
  const margin = sampleMargin(loop.map((p) => p.clone().applyMatrix4(inverse)));
  const area = crop(jaw, centre, 18, inverse);
  const reach = Math.max(...margin.map((p) => Math.hypot(p.x, p.y))) + 0.6;
  const prep = new MeshQuery(crop(area, new Vector3(), reach + 4, new Matrix4()));
  const opposing = antagonist && crop(antagonist, centre, 22, inverse);

  const m = prep.mesh, a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
  let undercutArea = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    a.fromArray(m.positions, m.indices[t] * 3);
    b.fromArray(m.positions, m.indices[t + 1] * 3);
    c.fromArray(m.positions, m.indices[t + 2] * 3);
    n.subVectors(b, a).cross(c.clone().sub(a));
    const twice = n.length();
    if (n.z / twice > -0.02) continue;
    a.add(b).add(c).divideScalar(3);
    const k = ((Math.round((Math.atan2(a.y, a.x) / (2 * Math.PI)) * NU) % NU) + NU) % NU, q = margin[k];
    if (Math.hypot(a.x, a.y) < Math.hypot(q.x, q.y) - 0.1 && a.z > q.z + 0.15) undercutArea += twice / 2;
  }
  return {
    frame, prep, neighbours: new MeshQuery(area),
    antagonist: opposing && opposing.indices.length ? new MeshQuery(opposing) : null,
    margin, tooth: toothFor(fdi), undercutArea,
  };
}

const marginDistance = (margin: Vector3[], p: Vector3) => {
  let best = Infinity;
  for (const q of margin) best = Math.min(best, p.distanceToSquared(q));
  return Math.sqrt(best);
};

/**
 * Fitting surface: the preparation grown by the cement gap and read as a height field along the
 * insertion axis. A height field cannot contain undercuts, so the crown can always be seated.
 */
function buildInner(ctx: CrownContext, params: CrownParams): Vector3[] {
  const { prep, margin } = ctx, g = toGeometry({ positions: prep.mesh.positions.slice(), indices: prep.mesh.indices });
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), idx = prep.mesh.indices;
  const p = new Vector3(), n = new Vector3(), q = new Vector3(), r = new Vector3();
  // On convex edges the averaged normal is short of the face offsets: lengthen it.
  const cos = new Float32Array(pos.count).fill(1);
  for (let t = 0; t < idx.length; t += 3) {
    p.fromBufferAttribute(pos, idx[t]);
    q.fromBufferAttribute(pos, idx[t + 1]).sub(p);
    r.fromBufferAttribute(pos, idx[t + 2]).sub(p);
    const f = q.cross(r).normalize();
    for (let k = 0; k < 3; k++) { const v = idx[t + k]; cos[v] = Math.min(cos[v], f.dot(n.fromBufferAttribute(nor, v))); }
  }
  const grown = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const gap = params.cementGap * smooth(params.sealBand * 0.6, params.sealBand, marginDistance(margin, p));
    p.addScaledVector(n, gap / Math.max(cos[i], 0.6)).toArray(grown, i * 3);
  }
  const surface = new MeshQuery({ positions: grown, indices: idx });
  const down = new Vector3(0, 0, -1), o = new Vector3(), dense = 260;
  const cast = (x: number, y: number) => {
    const d = surface.castFirst(o.set(x, y, 40), down);
    if (d === null) throw new Error('The scan has a hole inside the margin line.');
    return 40 - d;
  };
  const poleZ = cast(0, 0);
  const rows: [number, number][][] = margin.map((mp) => {
    const R = Math.hypot(mp.x, mp.y), line: [number, number][] = [[1, mp.z]];
    for (let i = 1; i < dense; i++) line.push([1 - i / dense, cast(mp.x * (1 - i / dense), mp.y * (1 - i / dense))]);
    line.push([0, poleZ]);
    // Even spacing along the profile gives steep walls as many points as flat parts.
    const len = [0];
    for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot((line[i][0] - line[i - 1][0]) * R, line[i][1] - line[i - 1][1]));
    const total = len[len.length - 1], out: [number, number][] = [];
    for (let j = 1, i = 1; j < NI; j++) {
      const s = (j / NI) * total;
      while (len[i] < s) i++;
      const t = (s - len[i - 1]) / (len[i] - len[i - 1] || 1);
      out.push([line[i - 1][0] + t * (line[i][0] - line[i - 1][0]), line[i - 1][1] + t * (line[i][1] - line[i - 1][1])]);
    }
    return out;
  });
  const verts: Vector3[] = [];
  for (let j = 0; j < NI - 1; j++) for (let k = 0; k < NU; k++) {
    const [f, z] = rows[k][j];
    verts.push(new Vector3(margin[k].x * f, margin[k].y * f, z));
  }
  verts.push(new Vector3(0, 0, poleZ));
  return verts;
}

/** Triangles for `rings` rings of NU vertices plus a pole. id(ring, k) gives the vertex number. */
function polarFaces(rings: number, id: (ring: number, k: number) => number, pole: number, flip: boolean): number[] {
  const f: number[] = [], tri = (a: number, b: number, c: number) => (flip ? f.push(a, c, b) : f.push(a, b, c));
  for (let k = 0; k < NU; k++) {
    const l = (k + 1) % NU;
    for (let j = 0; j < rings - 1; j++) {
      tri(id(j, k), id(j, l), id(j + 1, l));
      tri(id(j, k), id(j + 1, l), id(j + 1, k));
    }
    tri(id(rings - 1, k), id(rings - 1, l), pole);
  }
  return f;
}

/** Tooth size and position that fill the gap between the neighbours and reach the opposing teeth. */
function autoFit(ctx: CrownContext) {
  const { tooth, margin, neighbours, antagonist } = ctx, o = new Vector3(), d = new Vector3();
  const xs = margin.map((p) => p.x), ys = margin.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const side = (s: number) => {
    let best: number | null = null;
    for (let z = tooth.h * 0.35; z < tooth.h * 0.9; z += 0.4) for (let y = -2; y <= 2; y += 0.5) {
      const h = neighbours.castFront(o.set(0, y, z), d.set(s, 0, 0), 13);
      if (h !== null && h > (s > 0 ? x1 : -x0) - 0.3 && (best === null || h < best)) best = h;
    }
    return best;
  };
  let right = side(1), left = side(-1);
  const half = tooth.md / 2, mid = (x0 + x1) / 2;
  if (right === null && left === null) { right = half + mid; left = half - mid; }
  else if (right === null) right = Math.max(tooth.md - left!, x1 + 0.4);
  else if (left === null) left = Math.max(tooth.md - right, -x0 + 0.4);
  // A trace wider than the gap, so that trimming leaves real contact areas.
  const width = right! + left! + 0.12, shiftX = (right! - left!) / 2;
  const scale = Math.min(Math.max(width / tooth.md, 0.85), 1.15);
  const depth = Math.max(tooth.bl * scale, y1 - y0 + 0.8), shiftY = (y0 + y1) / 2;
  let height = tooth.h;
  if (antagonist) {
    const up = new Vector3(0, 0, 1);
    for (let pass = 0; pass < 4; pass++) {
      const t = { ...tooth, md: width, bl: depth, h: height };
      let room = Infinity;
      for (let a = 0.6; a < 1; a += 0.05) for (let k = 0; k < 48; k++) {
        const [x, y, z] = toothPoint(t, (k / 48) * 2 * Math.PI, a);
        const hit = antagonist.castFront(o.set(x + shiftX, y + shiftY, 1), up, 25);
        if (hit !== null) room = Math.min(room, hit + 1 - z);
      }
      if (room === Infinity) break;
      height = Math.min(Math.max(height + room + 0.12, 3), tooth.h * 1.6);
    }
  }
  return { width, depth, height, shiftX, shiftY };
}

function buildOuter(ctx: CrownContext, params: CrownParams, fit: Crown['fit']): Vector3[] {
  const shape: ToothShape = {
    ...ctx.tooth, md: fit.width * params.width, bl: fit.depth * params.depth, h: fit.height * params.height,
  };
  const rot = (params.rotation * Math.PI) / 180, cr = Math.cos(rot), sr = Math.sin(rot);
  const sx = fit.shiftX + params.shiftX, sy = fit.shiftY + params.shiftY;
  const place = ([x, y, z]: [number, number, number]) => new Vector3(x * cr - y * sr + sx, x * sr + y * cr + sy, z);
  const fine = 200, grid: Vector3[][] = [];
  for (let k = 0; k < NU; k++) {
    const phi = (k / NU) * 2 * Math.PI, m = ctx.margin[k];
    const line: Vector3[] = [], len = [0];
    for (let i = 0; i <= fine; i++) {
      const p = place(toothPoint(shape, phi - rot, i / fine));
      line.push(p);
      if (i) len.push(len[i - 1] + p.distanceTo(line[i - 1]));
    }
    const total = len[fine], off = m.clone().sub(line[0]), col = [m.clone()];
    for (let j = 1, i = 1; j < NV; j++) {
      const s = (j / NV) * total;
      while (len[i] < s) i++;
      const p = line[i - 1].clone().lerp(line[i], (s - len[i - 1]) / (len[i] - len[i - 1] || 1));
      // Emergence: leave the margin smoothly and reach the library shape near its widest part.
      col.push(p.addScaledVector(off, 1 - smooth(0, 0.42 * shape.h, s)));
    }
    grid.push(col);
  }
  const verts: Vector3[] = [];
  for (let j = 0; j < NV; j++) for (let k = 0; k < NU; k++) verts.push(grid[k][j]);
  verts.push(place(toothPoint(shape, 0, 1)));
  return verts;
}

function adapt(ctx: CrownContext, params: CrownParams, verts: Vector3[]) {
  const o = new Vector3(), d = new Vector3(), up = new Vector3(0, 0, 1);
  if (params.adaptNeighbours) for (let i = NU; i < verts.length - 1; i++) {
    const p = verts[i], m = ctx.margin[i % NU], r = Math.hypot(p.x, p.y), base = Math.hypot(m.x, m.y);
    if (r < 1 || Math.abs(p.x) < Math.abs(p.y) * 0.6) continue;
    d.set(p.x / r, p.y / r, 0);
    const from = Math.min(base * 0.95, r), hit = ctx.neighbours.castFront(o.set(d.x * from, d.y * from, p.z), d, 12);
    if (hit === null) continue;
    const limit = Math.max(from + hit - params.proximalGap, base * 0.9);
    if (r > limit) { p.x = d.x * limit; p.y = d.y * limit; }
  }
  if (params.adaptOcclusion && ctx.antagonist) for (let i = NU; i < verts.length; i++) {
    const p = verts[i];
    if (p.z < 2) continue;
    const hit = ctx.antagonist.castFront(o.set(p.x, p.y, 1), up, 25);
    if (hit !== null) p.z = Math.min(p.z, Math.max(1 + hit - params.occlusalGap, 1.5));
  }
}

/** Thickness the wall must have at a given distance from the margin. */
const required = (min: number, fromMargin: number) => min * Math.min(1, fromMargin / EDGE);

function enforce(ctx: CrownContext, params: CrownParams, verts: Vector3[], inner: MeshQuery) {
  const q = new Vector3(), n = new Vector3();
  let todo = verts.map((_, i) => i).slice(NU);
  // Moving a vertex changes nothing for the others, so only moved ones are looked at again.
  for (let pass = 0; pass < 3; pass++) todo = todo.filter((i) => {
    const p = verts[i], s = inner.signedDistance(p);
    if (s >= params.minThickness) return false;
    const need = required(params.minThickness + 0.01, marginDistance(ctx.margin, p));
    if (s >= need) return false;
    inner.closest(p, q, n);
    if (s > 0.05) n.subVectors(p, q).normalize();
    p.copy(q).addScaledVector(n, need);
    return true;
  });
}

const flat = (v: Vector3[]) => {
  const f = new Float32Array(v.length * 3);
  v.forEach((p, i) => p.toArray(f, i * 3));
  return f;
};
/** The fitting surface depends on the gap settings only, so shape changes can reuse it. */
const innerCache = new WeakMap<CrownContext, { key: string; verts: Vector3[]; inner: MeshQuery }>();
function innerFor(ctx: CrownContext, params: CrownParams) {
  const key = `${params.cementGap}/${params.sealBand}`, old = innerCache.get(ctx);
  if (old?.key === key) return old;
  const verts = buildInner(ctx, params), all = [...ctx.margin, ...verts];
  const inner = new MeshQuery({
    positions: flat(all),
    indices: Uint32Array.from(polarFaces(NI, (j, k) => j * NU + k, all.length - 1, false)),
  });
  const made = { key, verts, inner };
  innerCache.set(ctx, made);
  return made;
}

/**
 * Build the crown. `sculpt` holds one xyz displacement per outer vertex; the grid layout never
 * changes, so hand sculpting survives changes to any parameter.
 */
export function buildCrown(ctx: CrownContext, params: CrownParams, sculpt?: Float32Array): Crown {
  const fit = autoFit(ctx), outer = buildOuter(ctx, params, fit);
  const { verts: innerVerts, inner } = innerFor(ctx, params);
  adapt(ctx, params, outer);
  if (params.enforceThickness) enforce(ctx, params, outer, inner);
  if (sculpt) for (let i = NU; i < OUTER; i++) {
    outer[i].x += sculpt[i * 3]; outer[i].y += sculpt[i * 3 + 1]; outer[i].z += sculpt[i * 3 + 2];
  }
  const faces = polarFaces(NV, (j, k) => j * NU + k, OUTER - 1, false);
  for (const f of polarFaces(NI, (j, k) => (j === 0 ? k : OUTER + (j - 1) * NU + k), OUTER + innerVerts.length - 1, true)) faces.push(f);
  return { mesh: { positions: flat([...outer, ...innerVerts]), indices: Uint32Array.from(faces) }, inner, fit };
}

export type HeatMode = 'thickness' | 'occlusal' | 'proximal';

/** Millimetres per outer vertex. NaN where the measure does not apply. */
export function measure(ctx: CrownContext, crown: Crown, mode: HeatMode): Float32Array {
  const out = new Float32Array(OUTER).fill(NaN), p = new Vector3(), pos = crown.mesh.positions;
  for (let i = NU; i < OUTER; i++) {
    p.fromArray(pos, i * 3);
    if (mode === 'thickness') {
      if (marginDistance(ctx.margin, p) > EDGE) out[i] = crown.inner.signedDistance(p);
    } else if (mode === 'occlusal') {
      if (ctx.antagonist && p.z > 1.5) out[i] = ctx.antagonist.signedDistance(p);
    } else if (Math.hypot(p.x, p.y) > 2 && Math.abs(p.x) > Math.abs(p.y) * 0.7 && marginDistance(ctx.margin, p) > EDGE) {
      out[i] = ctx.neighbours.signedDistance(p);
    }
  }
  return out;
}

export function report(ctx: CrownContext, crown: Crown): CrownReport {
  const min = (a: Float32Array, keep: (i: number) => boolean = () => true) => {
    let m = Infinity;
    a.forEach((v, i) => { if (v < m && keep(i)) m = v; });
    return m === Infinity ? null : m;
  };
  const pos = crown.mesh.positions, near = measure(ctx, crown, 'proximal');
  // Fit is measured at vertices and face centres, against the untouched scan.
  const m = crown.inner.mesh, p = new Vector3(), q = new Vector3();
  let minGap = Infinity, sum = 0, count = 0;
  const probe = () => {
    const s = ctx.prep.signedDistance(p);
    minGap = Math.min(minGap, s);
    if (marginDistance(ctx.margin, p) > EDGE) { sum += s; count++; }
  };
  for (let t = 0; t < m.indices.length; t += 6) {
    p.fromArray(m.positions, m.indices[t] * 3);
    probe();
    p.add(q.fromArray(m.positions, m.indices[t + 1] * 3)).add(q.fromArray(m.positions, m.indices[t + 2] * 3)).divideScalar(3);
    probe();
  }
  return {
    watertight: isWatertight(crown.mesh), volume: volume(crown.mesh),
    minThickness: min(measure(ctx, crown, 'thickness')) ?? 0,
    minGap, meanGap: count ? sum / count : 0,
    occlusal: min(measure(ctx, crown, 'occlusal')),
    mesialDistal: [min(near, (i) => pos[i * 3] < 0), min(near, (i) => pos[i * 3] > 0)],
    undercutArea: ctx.undercutArea,
  };
}
