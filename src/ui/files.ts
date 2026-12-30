import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { weld } from '../core/mesh';
import type { TriMesh } from '../core/mesh';

export function parseScan(name: string, data: ArrayBuffer): TriMesh {
  const ext = name.split('.').pop()!.toLowerCase();
  const parts: BufferGeometry[] = [];
  if (ext === 'stl') parts.push(new STLLoader().parse(data));
  else if (ext === 'ply') parts.push(new PLYLoader().parse(data));
  else if (ext === 'obj') new OBJLoader().parse(new TextDecoder().decode(data)).traverse((o) => { if (o instanceof Mesh) parts.push(o.geometry); });
  else throw new Error('Use an STL, PLY or OBJ file.');
  const soup: number[][] = parts.map((g) => {
    const p = g.getAttribute('position'), out: number[] = [];
    if (!p) return out;
    const n = g.index ? g.index.count : p.count;
    for (let i = 0; i < n; i++) { const v = g.index ? g.index.getX(i) : i; out.push(p.getX(v), p.getY(v), p.getZ(v)); }
    return out;
  });
  const m = weld(Float32Array.from(soup.length === 1 ? soup[0] : soup.flat()));
  if (m.indices.length < 300) throw new Error('This file has no usable surface. Point clouds without triangles do not work.');
  if (!m.positions.every(Number.isFinite)) throw new Error('This file has invalid coordinates.');
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < m.positions.length; i += 3) { lo = Math.min(lo, m.positions[i]); hi = Math.max(hi, m.positions[i]); }
  if (hi - lo < 5 || hi - lo > 200) throw new Error(`The scan is ${(hi - lo).toFixed(1)} units wide. Export it in millimetres.`);
  return m;
}

type Claude = { use(name: 'downloads'): Promise<{ save(f: { filename: string; data: Blob }): Promise<unknown> } | null> };
export async function saveFile(filename: string, data: Blob) {
  const host = (window as { claude?: Claude }).claude;
  if (host?.use) {
    const d = await host.use('downloads');
    if (!d) throw new Error('Downloads are not available in this view.');
    await d.save({ filename, data });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
