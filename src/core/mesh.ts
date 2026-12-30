import { BufferAttribute, BufferGeometry, Matrix4, Ray, Triangle, Vector3, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { HitPointInfo } from 'three-mesh-bvh';

/** Plain indexed triangle mesh. All lengths in the project are millimetres. */
export interface TriMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

/** Merge bit-identical vertices, so that triangle soup (STL) gets real connectivity. */
export function weld(positions: ArrayLike<number>, indices?: ArrayLike<number> | null): TriMesh {
  const corners = indices ? indices.length : positions.length / 3;
  const src = positions instanceof Float32Array ? positions : Float32Array.from(positions);
  const bits = new Int32Array(src.buffer, src.byteOffset, src.length);
  let size = 1024;
  while (size < corners * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  const out = new Float32Array(src.length);
  const outBits = new Int32Array(out.buffer);
  const idx = new Uint32Array(corners);
  let count = 0;
  for (let c = 0; c < corners; c++) {
    const v = (indices ? indices[c] : c) * 3;
    // "+ 0" turns -0 into 0 so the two compare equal.
    src[v] += 0; src[v + 1] += 0; src[v + 2] += 0;
    const a = bits[v], b = bits[v + 1], d = bits[v + 2];
    let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(d, 83492791);
    h = (h ^ (h >>> 15)) & (size - 1);
    for (;;) {
      const e = table[h];
      if (e < 0) {
        table[h] = count;
        out[count * 3] = src[v]; out[count * 3 + 1] = src[v + 1]; out[count * 3 + 2] = src[v + 2];
        idx[c] = count++;
        break;
      }
      if (outBits[e * 3] === a && outBits[e * 3 + 1] === b && outBits[e * 3 + 2] === d) { idx[c] = e; break; }
      h = (h + 1) & (size - 1);
    }
  }
  const kept: number[] = [];
  for (let t = 0; t < corners; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a !== b && b !== c && c !== a) kept.push(a, b, c);
  }
  return { positions: out.slice(0, count * 3), indices: Uint32Array.from(kept) };
}

export function toGeometry(m: TriMesh): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.positions, 3));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeVertexNormals();
  return g;
}

/** Triangles with a vertex within `radius` of `centre`, moved by `transform`. */
export function crop(m: TriMesh, centre: Vector3, radius: number, transform: Matrix4): TriMesh {
  const p = m.positions, r2 = radius * radius;
  const map = new Int32Array(p.length / 3).fill(-1);
  const near = (i: number) => {
    const x = p[i * 3] - centre.x, y = p[i * 3 + 1] - centre.y, z = p[i * 3 + 2] - centre.z;
    return x * x + y * y + z * z < r2;
  };
  const pos: number[] = [], idx: number[] = [], v = new Vector3();
  const add = (i: number) => {
    if (map[i] < 0) {
      map[i] = pos.length / 3;
      v.fromArray(p, i * 3).applyMatrix4(transform);
      pos.push(v.x, v.y, v.z);
    }
    return map[i];
  };
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = m.indices[t], b = m.indices[t + 1], c = m.indices[t + 2];
    if (near(a) || near(b) || near(c)) idx.push(add(a), add(b), add(c));
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
}

/** Spatial queries (rays, closest point, signed distance) on one mesh. */
export class MeshQuery {
  readonly geometry: BufferGeometry;
  readonly bvh: MeshBVH;
  private readonly normals: BufferAttribute;
  private readonly hit = { point: new Vector3(), distance: 0, faceIndex: 0 } as HitPointInfo;
  private readonly tri = new Triangle();
  private readonly bary = new Vector3();
  private readonly tmp = new Vector3();
  private readonly ray = new Ray();

  constructor(readonly mesh: TriMesh) {
    this.geometry = toGeometry({ positions: mesh.positions, indices: mesh.indices.slice() });
    this.normals = this.geometry.getAttribute('normal') as BufferAttribute;
    this.bvh = new MeshBVH(this.geometry);
  }

  /** First hit whose surface faces the ray origin, so rays may start inside a solid. */
  castFront(origin: Vector3, dir: Vector3, maxDistance = Infinity): number | null {
    this.ray.origin.copy(origin);
    this.ray.direction.copy(dir);
    let best = maxDistance, found = false;
    for (const h of this.bvh.raycast(this.ray, DoubleSide, 0, maxDistance)) {
      if (h.distance < best && h.face && h.face.normal.dot(dir) < 0) { best = h.distance; found = true; }
    }
    return found ? best : null;
  }

  castFirst(origin: Vector3, dir: Vector3): number | null {
    this.ray.origin.copy(origin);
    this.ray.direction.copy(dir);
    return this.bvh.raycastFirst(this.ray, DoubleSide)?.distance ?? null;
  }

  closest(p: Vector3, outPoint: Vector3, outNormal?: Vector3): number {
    this.bvh.closestPointToPoint(p, this.hit);
    outPoint.copy(this.hit.point);
    if (outNormal) {
      const i = this.hit.faceIndex * 3, index = this.geometry.index!;
      const pos = this.geometry.getAttribute('position');
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      this.tri.a.fromBufferAttribute(pos, a);
      this.tri.b.fromBufferAttribute(pos, b);
      this.tri.c.fromBufferAttribute(pos, c);
      const w = this.tri.getBarycoord(outPoint, this.bary);
      if (!w) outNormal.set(0, 0, 1);
      else {
        outNormal.set(0, 0, 0)
          .addScaledVector(this.tmp.fromBufferAttribute(this.normals, a), w.x)
          .addScaledVector(this.tmp.fromBufferAttribute(this.normals, b), w.y)
          .addScaledVector(this.tmp.fromBufferAttribute(this.normals, c), w.z)
          .normalize();
      }
    }
    return this.hit.distance;
  }

  private readonly q = new Vector3();
  private readonly n = new Vector3();
  /** Positive on the side the surface normals point to. */
  signedDistance(p: Vector3): number {
    const d = this.closest(p, this.q, this.n);
    return this.tmp.subVectors(p, this.q).dot(this.n) < 0 ? -d : d;
  }
}

/** True when every edge is shared by exactly two triangles with opposite direction. */
export function isWatertight(m: TriMesh): boolean {
  const n = m.positions.length / 3, edges = new Set<number>();
  for (let t = 0; t < m.indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const key = m.indices[t + k] * n + m.indices[t + ((k + 1) % 3)];
      if (edges.has(key)) return false;
      edges.add(key);
    }
  }
  for (const key of edges) if (!edges.has((key % n) * n + Math.floor(key / n))) return false;
  return edges.size > 0;
}

/** Signed volume; positive when the triangles wind outwards. */
export function volume(m: TriMesh): number {
  const p = m.positions;
  let v = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = m.indices[t] * 3, b = m.indices[t + 1] * 3, c = m.indices[t + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

export function transformed(m: TriMesh, matrix: Matrix4): TriMesh {
  const positions = m.positions.slice(), v = new Vector3();
  for (let i = 0; i < positions.length; i += 3) v.fromArray(positions, i).applyMatrix4(matrix).toArray(positions, i);
  return { positions, indices: m.indices };
}

export function toBinarySTL(m: TriMesh, header = 'Dentilex - millimetres'): ArrayBuffer {
  const count = m.indices.length / 3;
  const buf = new ArrayBuffer(84 + count * 50), view = new DataView(buf);
  for (let i = 0; i < Math.min(80, header.length); i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, count, true);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
  let o = 84;
  for (let t = 0; t < count; t++, o += 50) {
    a.fromArray(m.positions, m.indices[t * 3] * 3);
    b.fromArray(m.positions, m.indices[t * 3 + 1] * 3);
    c.fromArray(m.positions, m.indices[t * 3 + 2] * 3);
    Triangle.getNormal(a, b, c, n);
    [n, a, b, c].forEach((v, k) => {
      view.setFloat32(o + k * 12, v.x, true);
      view.setFloat32(o + k * 12 + 4, v.y, true);
      view.setFloat32(o + k * 12 + 8, v.z, true);
    });
  }
  return buf;
}
