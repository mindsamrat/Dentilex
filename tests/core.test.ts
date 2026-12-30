import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { isWatertight, MeshQuery, toBinarySTL, transformed, volume, weld } from '../src/core/mesh';
import type { TriMesh } from '../src/core/mesh';
import { surfaceNets } from '../src/core/surfaceNets';
import { toothFor, toothField, toothPoint } from '../src/core/tooth';
import { crownFrame, detectMargin, marginNormal, occlusalDirection, sortLoop, traceLoop } from '../src/core/margin';
import { buildCrown, DEFAULTS, NU, OUTER, prepareContext, report, sampleMargin } from '../src/core/crown';
import type { Crown, CrownContext } from '../src/core/crown';

const load = (name: string): TriMesh => {
  const b = readFileSync(new URL(`../public/demo/${name}.ply`, import.meta.url));
  const g = new PLYLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
  return weld(g.getAttribute('position').array, g.index!.array);
};
const CENTRE = new Vector3(-21.59, -28.89, 1);

describe('mesh basics', () => {
  const ball = surfaceNets((x, y, z) => Math.hypot(x, y, z) - 4, [-5, -5, -5], [5, 5, 5], 0.25);
  it('meshes a closed, outward sphere of the right size', () => {
    expect(isWatertight(ball)).toBe(true);
    expect(volume(ball)).toBeCloseTo((4 / 3) * Math.PI * 64, -1);
  });
  it('knows inside from outside', () => {
    const q = new MeshQuery(ball);
    expect(q.signedDistance(new Vector3(0, 0, 6))).toBeCloseTo(2, 1);
    expect(q.signedDistance(new Vector3(3, 0, 0))).toBeCloseTo(-1, 1);
  });
  it('survives an STL round trip', () => {
    const g = new STLLoader().parse(toBinarySTL(ball));
    const back = weld(g.getAttribute('position').array);
    expect(back.positions.length).toBe(ball.positions.length);
    expect(isWatertight(back)).toBe(true);
  });
  it('detects an open mesh', () => {
    expect(isWatertight({ ...ball, indices: ball.indices.slice(3) })).toBe(false);
  });
});

describe('tooth library', () => {
  it.each([11, 13, 24, 36, 46])('surface points of %i lie on the implicit surface', (fdi) => {
    const t = toothFor(fdi);
    for (let k = 0; k < 24; k++) for (const a of [0.1, 0.4, 0.7, 0.9]) {
      const [x, y, z] = toothPoint(t, (k / 24) * 2 * Math.PI, a);
      expect(Math.abs(toothField(t, x, y, z))).toBeLessThan(0.12);
    }
  });
  it('rejects numbers outside the FDI scheme', () => expect(() => toothFor(59)).toThrow());
});

describe('margin', () => {
  it('orders points clicked at random', () => {
    const ring = [0, 3, 1, 4, 2].map((i) => new Vector3(Math.cos(i * 1.2566), Math.sin(i * 1.2566), 0));
    const s = sortLoop(ring, new Vector3(0, 0, 1));
    s.forEach((p, i) => expect(p.distanceTo(s[(i + 1) % 5])).toBeCloseTo(1.1756, 2));
  });
  it('refuses a folded loop', () => {
    expect(() => sampleMargin([[3, 0], [-3, 1], [3, 2], [-3, -2]].map(([x, y]) => new Vector3(x, y, 0)))).toThrow();
  });
});

describe('demo case, lower first molar', () => {
  let lower: TriMesh, upper: TriMesh, ctx: CrownContext, crown: Crown, points: Vector3[], loop: Vector3[], frame: Matrix4;
  beforeAll(() => {
    lower = load('lower'); upper = load('upper');
    const scan = new MeshQuery(lower);
    points = detectMargin(lower, scan, CENTRE.clone().setZ(5));
    const up = occlusalDirection(lower, points[0]);
    loop = traceLoop(sortLoop(points, up), scan);
    frame = crownFrame(lower, loop, marginNormal(loop, up));
    ctx = prepareContext(lower, upper, loop, frame, 46);
    crown = buildCrown(ctx, DEFAULTS);
  }, 60000);

  it('finds the designed margin within 0.3 mm', () => {
    // The generator put it on a superellipse at z = 0.9 + 0.35 (x/a)^2, rotated with the arch.
    const k = 0.062, slope = -2 * k * CENTRE.x, l = Math.hypot(1, slope);
    let worst = 0;
    for (const p of points) {
      const dx = p.x - CENTRE.x, dy = p.y - CENTRE.y;
      const x = (dx + dy * slope) / l, y = (-dx * slope + dy) / l, rx = 5.628 * 0.86, ry = 5.15 * 0.88;
      const radial = ((Math.abs(x / rx) ** 2.5 + Math.abs(y / ry) ** 2.5) ** 0.4 - 1) * Math.hypot(x, y);
      worst = Math.max(worst, Math.abs(radial), Math.abs(p.z - (0.9 + 0.35 * (x / 5.628) ** 2)));
    }
    console.log('margin worst error', worst.toFixed(3));
    expect(worst).toBeLessThan(0.3);
  });
  it('makes a printable crown that seats, touches and is thick enough', () => {
    const r = report(ctx, crown);
    console.log(r, crown.fit);
    expect(r.watertight).toBe(true);
    expect(r.volume).toBeGreaterThan(100);
    expect(r.minThickness).toBeGreaterThan(0.95);
    expect(r.minGap).toBeGreaterThan(-0.03);
    expect(r.meanGap).toBeGreaterThan(0.035);
    expect(r.meanGap).toBeLessThan(0.08);
    expect(Math.abs(r.occlusal!)).toBeLessThan(0.1);
    for (const g of r.mesialDistal) expect(Math.abs(g!)).toBeLessThan(0.1);
  });
  it('has a fitting surface without undercuts', () => {
    const m = crown.inner.mesh, a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let t = 0; t < m.indices.length; t += 3) {
      a.fromArray(m.positions, m.indices[t] * 3);
      b.fromArray(m.positions, m.indices[t + 1] * 3).sub(a);
      c.fromArray(m.positions, m.indices[t + 2] * 3).sub(a);
      expect(b.cross(c).z).toBeGreaterThan(-1e-6);
    }
  });
  it('follows the cement gap setting', () => {
    const wide = report(ctx, buildCrown(ctx, { ...DEFAULTS, cementGap: 0.12 }));
    expect(wide.meanGap).toBeGreaterThan(0.09);
    expect(wide.meanGap).toBeLessThan(0.16);
  });
  it('keeps sculpting on rebuild and leaves the margin alone', () => {
    const d = new Float32Array(OUTER * 3).fill(0.1);
    const s = buildCrown(ctx, DEFAULTS, d).mesh.positions, b = crown.mesh.positions;
    expect(s[(OUTER - 1) * 3 + 2] - b[(OUTER - 1) * 3 + 2]).toBeCloseTo(0.1, 4);
    for (let i = 0; i < NU * 3; i++) expect(s[i]).toBe(b[i]);
  });
  it('works the same for an upper tooth (case turned over)', () => {
    const flip = new Matrix4().makeRotationX(Math.PI);
    const jaw = transformed(lower, flip), scan = new MeshQuery(jaw), pts = points.map((p) => p.clone().applyMatrix4(flip));
    const up = occlusalDirection(jaw, pts[0]), lp = traceLoop(sortLoop(pts, up), scan);
    expect(up.z).toBeLessThan(-0.5);
    const c = prepareContext(jaw, transformed(upper, flip), lp, crownFrame(jaw, lp, marginNormal(lp, up)), 16);
    const r = report(c, buildCrown(c, DEFAULTS));
    expect(r.watertight).toBe(true);
    expect(r.minThickness).toBeGreaterThan(0.95);
    expect(r.minGap).toBeGreaterThan(-0.03);
  });
  it('works without opposing teeth', () => {
    const c = prepareContext(lower, null, loop, frame, 46), r = report(c, buildCrown(c, DEFAULTS));
    expect(r.occlusal).toBeNull();
    expect(r.watertight).toBe(true);
  });
});
