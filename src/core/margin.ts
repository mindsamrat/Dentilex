import { Matrix4, Vector3 } from 'three';
import type { MeshQuery, TriMesh } from './mesh';

/**
 * Direction out of the jaw. The area vectors of an open scan add up to its (missing) base, which
 * makes the sum over the whole scan very stable. A closed model sums to zero: then the thinnest
 * direction of the model is used, on the side the surface near `near` faces.
 */
export function occlusalDirection(m: TriMesh, near: Vector3): Vector3 {
  const p = m.positions, sum = new Vector3(), local = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
  let area = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    a.fromArray(p, m.indices[t] * 3);
    b.fromArray(p, m.indices[t + 1] * 3).sub(a);
    c.fromArray(p, m.indices[t + 2] * 3).sub(a);
    b.cross(c);
    area += b.length();
    sum.add(b);
    if (a.distanceToSquared(near) < 64) local.add(b);
  }
  if (sum.length() > area * 0.05) return sum.normalize();
  const mean = new Vector3(), n = p.length / 3, d = new Vector3();
  for (let i = 0; i < p.length; i += 3) mean.add(d.fromArray(p, i));
  mean.divideScalar(n);
  const cov = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < p.length; i += 3) {
    d.fromArray(p, i).sub(mean);
    [d.x * d.x, d.y * d.y, d.z * d.z, d.x * d.y, d.x * d.z, d.y * d.z].forEach((v, k) => { cov[k] += v / n; });
  }
  // Power iteration on (trace - C) converges to the direction of least spread.
  const tr = cov[0] + cov[1] + cov[2], z = local.clone().normalize();
  if (z.lengthSq() === 0) z.set(0.3, 0.2, 0.9).normalize();
  const sign = z.clone();
  for (let i = 0; i < 200; i++) z.set(
    (tr - cov[0]) * z.x - cov[3] * z.y - cov[4] * z.z,
    -cov[3] * z.x + (tr - cov[1]) * z.y - cov[5] * z.z,
    -cov[4] * z.x - cov[5] * z.y + (tr - cov[2]) * z.z,
  ).normalize();
  return z.dot(sign) < 0 ? z.negate() : z;
}

export function centroid(points: Vector3[]): Vector3 {
  return points.reduce((s, p) => s.add(p), new Vector3()).divideScalar(points.length || 1);
}

/** Any two unit axes perpendicular to z. */
export function basis(z: Vector3): [Vector3, Vector3] {
  const x = Math.abs(z.x) < 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  x.addScaledVector(z, -x.dot(z)).normalize();
  return [x, new Vector3().crossVectors(z, x)];
}

/** Put loop points in order around their centre, so they may be clicked in any order. */
export function sortLoop(points: Vector3[], up: Vector3): Vector3[] {
  const c = centroid(points), [x, y] = basis(up), d = new Vector3();
  const angle = (p: Vector3) => { d.subVectors(p, c); return Math.atan2(d.dot(y), d.dot(x)); };
  return points.map((p) => ({ p, a: angle(p) })).sort((m, n) => m.a - n.a).map((e) => e.p);
}

/** Closed Catmull-Rom curve through the points, laid onto the scan. */
export function traceLoop(points: Vector3[], scan: MeshQuery, perSegment = 14): Vector3[] {
  const n = points.length, out: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment, t2 = t * t, t3 = t2 * t, p = new Vector3();
      p.addScaledVector(a, (-t3 + 2 * t2 - t) / 2).addScaledVector(b, (3 * t3 - 5 * t2 + 2) / 2)
        .addScaledVector(c, (-3 * t3 + 4 * t2 + t) / 2).addScaledVector(d, (t3 - t2) / 2);
      scan.closest(p, p);
      out.push(p);
    }
  }
  return out;
}

/**
 * Propose a margin from one click on top of a prepared tooth. Height profiles are read outwards
 * in all directions; the margin is the outer edge of the ledge below the steep axial wall.
 * It is a starting point for the technician, not a decision.
 */
export function detectMargin(m: TriMesh, scan: MeshQuery, click: Vector3, count = 18): Vector3[] {
  const up = occlusalDirection(m, click), [x, y] = basis(up);
  const step = 0.08, steps = 95, rays = 72, down = up.clone().negate();
  const o = new Vector3(), dir = new Vector3();
  let centre = click.clone(), radii: number[] = [], heights: number[] = [];
  for (let pass = 0; pass < 2; pass++) {
    radii = []; heights = [];
    for (let a = 0; a < rays; a++) {
      const phi = (a / rays) * 2 * Math.PI;
      dir.copy(x).multiplyScalar(Math.cos(phi)).addScaledVector(y, Math.sin(phi));
      const h: number[] = [];
      for (let i = 0; i <= steps; i++) {
        o.copy(centre).addScaledVector(dir, i * step).addScaledVector(up, 15);
        const d = scan.castFirst(o, down);
        h.push(d === null ? -20 : 15 - d);
      }
      const slope = (i: number) => (h[Math.min(i + 1, steps)] - h[Math.max(i - 1, 0)]) / (2 * step);
      // Foot of the axial wall: the first flat place after a real drop.
      let i = 1;
      while (i < steps && !(slope(i) < -2)) i++;
      const start = h[Math.max(0, i - 2)];
      while (i < steps && !(start - h[i] > 1.2 && slope(i) > -1.1)) i++;
      // Outer edge: the sharpest downward bend on the ledge.
      let best = 0, at = -1;
      for (let j = i; j < Math.min(steps - 2, i + Math.round(1.8 / step)); j++) {
        // Rising again is gum; well below the ledge is past the margin.
        if (slope(j) > 1.5 || h[j] < h[i] - 0.7) break;
        const bend = Math.atan(slope(j - 1)) - Math.atan(slope(j + 2));
        if (bend > best) { best = bend; at = j; }
      }
      radii.push(at < 0 || best < 0.25 ? NaN : at * step);
      heights.push(at < 0 ? NaN : h[at]);
    }
    if (radii.filter(Number.isFinite).length < rays * 0.6) throw new Error('No clear margin found around this point. Place the points by hand.');
    // Running median over neighbouring directions removes strays and fills gaps.
    const median = (arr: number[], a: number) => {
      for (let w = 3; w < rays / 2; w += 2) {
        const v: number[] = [];
        for (let k = -w; k <= w; k++) { const q = arr[(a + k + rays) % rays]; if (Number.isFinite(q)) v.push(q); }
        if (v.length >= 3) return v.sort((p, q) => p - q)[v.length >> 1];
      }
      return 0;
    };
    radii = radii.map((_, a, arr) => median(arr, a));
    heights = heights.map((_, a, arr) => median(arr, a));
    if (pass === 0) {
      const shift = new Vector3();
      radii.forEach((r, a) => {
        const phi = (a / rays) * 2 * Math.PI;
        shift.addScaledVector(x, (r * Math.cos(phi)) / rays).addScaledVector(y, (r * Math.sin(phi)) / rays);
      });
      centre = centre.clone().add(shift);
    }
  }
  return Array.from({ length: count }, (_, i) => {
    const a = Math.round((i * rays) / count) % rays, phi = (a / rays) * 2 * Math.PI;
    const p = centre.clone().addScaledVector(x, radii[a] * Math.cos(phi)).addScaledVector(y, radii[a] * Math.sin(phi)).addScaledVector(up, heights[a]);
    scan.closest(p, p);
    return p;
  });
}

/** Default path of insertion: perpendicular to the margin's best-fit plane (Newell). */
export function marginNormal(loop: Vector3[], up: Vector3): Vector3 {
  const n = new Vector3();
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length];
    n.x += (p.y - q.y) * (p.z + q.z); n.y += (p.z - q.z) * (p.x + q.x); n.z += (p.x - q.x) * (p.y + q.y);
  });
  n.normalize();
  return n.dot(up) < 0 ? n.negate() : n;
}

/**
 * Crown frame -> scan. Origin at the margin centre, z along the insertion axis,
 * x along the arch (from the neighbouring teeth), y towards the cheek.
 */
export function crownFrame(m: TriMesh, loop: Vector3[], axis: Vector3): Matrix4 {
  const c = centroid(loop), z = axis.clone().normalize(), [u, v] = basis(z), d = new Vector3();
  const p = m.positions, arch = new Vector3();
  let xx = 0, xy = 0, yy = 0, n = 0;
  for (let i = 0; i < p.length; i += 3) {
    d.fromArray(p, i);
    arch.add(d); n++;
    d.sub(c);
    const h = d.dot(z);
    d.addScaledVector(z, -h);
    // Tooth crowns only (above the margin), within about one tooth on each side.
    if (h < 1.5 || d.lengthSq() > 13 * 13) continue;
    const a = d.dot(u), b = d.dot(v);
    xx += a * a; xy += a * b; yy += b * b;
  }
  arch.divideScalar(n || 1);
  const t = 0.5 * Math.atan2(2 * xy, xx - yy);
  const x = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
  let y = new Vector3().crossVectors(z, x);
  if (y.dot(d.subVectors(c, arch)) < 0) { x.negate(); y = y.negate(); }
  return new Matrix4().makeBasis(x, y, z).setPosition(c);
}
