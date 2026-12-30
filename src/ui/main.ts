import * as T from 'three';
import { MeshQuery, toBinarySTL, transformed } from '../core/mesh';
import type { TriMesh } from '../core/mesh';
import { basis, centroid, crownFrame, detectMargin, marginNormal, occlusalDirection, sortLoop, traceLoop } from '../core/margin';
import { buildCrown, DEFAULTS, measure, NU, OUTER, prepareContext, report } from '../core/crown';
import type { Crown, CrownContext, CrownParams, HeatMode } from '../core/crown';
import { isUpper, toothFor } from '../core/tooth';
import { CROWN, SCAN, Viewer } from './viewer';
import type { Pointer } from './viewer';
import { parseScan, saveFile } from './files';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!;
type Jaw = 'lower' | 'upper';
type Step = 'scans' | 'margin' | 'direction' | 'crown' | 'export';
type Tool = 'none' | 'add' | 'remove' | 'smooth';
const STEPS: [Step, string][] = [['scans', 'Scans'], ['margin', 'Margin'], ['direction', 'Direction'], ['crown', 'Crown'], ['export', 'Export']];

const state = {
  step: 'scans' as Step, fdi: 46,
  scans: {} as Partial<Record<Jaw, { name: string; mesh: TriMesh; query: MeshQuery; view: ReturnType<Viewer['makeMesh']> }>>,
  points: [] as T.Vector3[], loop: [] as T.Vector3[], up: new T.Vector3(0, 0, 1),
  axis: null as T.Vector3 | null, detecting: false,
  params: { ...DEFAULTS } as CrownParams,
  sculpt: new Float32Array(OUTER * 3) as Float32Array, tool: 'none' as Tool, brush: 1.6, strength: 0.05,
  heat: 'occlusal' as HeatMode | 'none',
  ctx: null as CrownContext | null, crown: null as Crown | null,
  hidden: { lower: false, upper: false, crown: false }, cut: false,
};
const jaw = (): Jaw => (isUpper(state.fdi) ? 'upper' : 'lower');
const jawScan = () => state.scans[jaw()];

/* ---------- 3D view ---------- */
let dragPoint = -1, stroke = false;
const viewer = new Viewer($<HTMLCanvasElement>('#view'), {
  down(p) {
    if (state.step === 'margin') {
      dragPoint = nearestPoint(p);
      if (dragPoint >= 0) { remember(); return true; }
    }
    if (state.step === 'crown' && state.tool !== 'none' && crownView && viewer.pick(p, [crownView])) {
      rememberSculpt(); stroke = true; sculptAt(p); return true;
    }
    return false;
  },
  move(p) {
    if (dragPoint >= 0) {
      const hit = viewer.pick(p, [jawScan()!.view]);
      if (hit) { state.points[dragPoint].copy(hit.point); retrace(); }
    } else if (stroke) sculptAt(p);
  },
  up() {
    if (dragPoint >= 0) { dragPoint = -1; marginChanged(); }
    if (stroke) { stroke = false; paintHeat(); renderPanel(); }
  },
  click(p) {
    if (state.step !== 'margin' || !jawScan()) return;
    const near = nearestPoint(p);
    if (p.event.button === 2 || (p.event.button === 0 && p.event.altKey)) {
      if (near >= 0) { remember(); state.points.splice(near, 1); marginChanged(); }
      return;
    }
    if (p.event.button !== 0) return;
    const hit = viewer.pick(p, [jawScan()!.view]);
    if (!hit) return;
    if (state.detecting) return void detect(hit.point);
    remember();
    state.points.push(hit.point.clone());
    if (state.points.length > 2) state.points = sortLoop(state.points, state.up);
    marginChanged();
  },
  hover(p) {
    const c = $('#view');
    if (state.step === 'margin') c.style.cursor = nearestPoint(p) >= 0 ? 'grab' : 'crosshair';
    else if (state.step === 'crown' && state.tool !== 'none') c.style.cursor = 'crosshair';
    else c.style.cursor = '';
  },
});

const handles = new T.Group(), axisArrow = new T.Group();
let line: T.Mesh | null = null, crownView: ReturnType<Viewer['makeMesh']> | null = null;
viewer.scene.add(handles, axisArrow);
const red = new T.MeshBasicMaterial({ color: '#ff5a36' }), dot = new T.SphereGeometry(0.19, 16, 12);

function nearestPoint(p: Pointer): number {
  const limit = (p.event.pointerType === 'touch' ? 22 : 10) * viewer.mmPerPixel, v = new T.Vector3(), cam = viewer.camera;
  let best = -1, d = limit;
  state.points.forEach((q, i) => {
    v.copy(q).project(cam);
    const m = Math.hypot(((v.x - p.x) * (cam.right - cam.left)) / 2, ((v.y - p.y) * (cam.top - cam.bottom)) / 2) / cam.zoom;
    if (m < d) { d = m; best = i; }
  });
  return best;
}

function retrace() {
  handles.clear();
  if (state.step === 'margin') for (const p of state.points) { const m = new T.Mesh(dot, red); m.position.copy(p); handles.add(m); }
  if (line) { viewer.scene.remove(line); line.geometry.dispose(); line = null; }
  state.loop = state.points.length >= 4 ? traceLoop(sortLoop(state.points, state.up), jawScan()!.query) : [];
  if (state.loop.length) {
    line = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(state.loop, true), state.loop.length * 2, 0.065, 6, true), red);
    viewer.scene.add(line);
  }
  refreshVisibility();
}

/* ---------- undo ---------- */
const marginUndo: T.Vector3[][] = [], sculptUndo: Float32Array[] = [];
const remember = () => { marginUndo.push(state.points.map((p) => p.clone())); if (marginUndo.length > 60) marginUndo.shift(); };
const rememberSculpt = () => { sculptUndo.push(state.sculpt.slice()); if (sculptUndo.length > 25) sculptUndo.shift(); };
function undo() {
  if (state.step === 'margin' && marginUndo.length) { state.points = marginUndo.pop()!; marginChanged(); }
  else if (state.step === 'crown' && sculptUndo.length) { state.sculpt = sculptUndo.pop()!; void rebuild(); renderPanel(); }
}

/* ---------- actions ---------- */
function message(text = '') { $('#message').textContent = text; $('#message').hidden = !text; }
const fail = (e: unknown) => message(e instanceof Error ? e.message : String(e));
let working = 0;
async function busy<R>(label: string, job: () => R | Promise<R>): Promise<R | undefined> {
  working++;
  $('#busy').textContent = label; $('#busy').hidden = false;
  await new Promise((r) => setTimeout(r, 30));
  try { message(); return await job(); } catch (e) { fail(e); return undefined; } finally { if (--working === 0) $('#busy').hidden = true; }
}

function dropCrown() {
  state.ctx = null; state.crown = null;
  if (crownView) { viewer.scene.remove(crownView); crownView.geometry.dispose(); crownView = null; }
}
function resetDesign() {
  dropCrown();
  state.points = []; state.axis = null; marginUndo.length = 0;
  resetSculpt();
  state.params = { ...DEFAULTS };
  const scan = jawScan();
  if (scan) state.up = occlusalDirection(scan.mesh, new T.Vector3());
  retrace(); paintUndercuts();
}
function resetSculpt() { state.sculpt = new Float32Array(OUTER * 3); sculptUndo.length = 0; }

function setScan(which: Jaw, name: string, mesh: TriMesh) {
  const old = state.scans[which];
  if (old) { viewer.scene.remove(old.view); old.view.geometry.dispose(); }
  const view = viewer.makeMesh(mesh, SCAN);
  viewer.scene.add(view);
  state.scans[which] = { name, mesh, query: new MeshQuery(mesh), view };
}
async function loadDemo() {
  await busy('Loading demo case', async () => {
    for (const which of ['lower', 'upper'] as Jaw[]) {
      const r = await fetch(`./demo/${which}.ply`);
      if (!r.ok) throw new Error('The demo case could not be loaded. You can still open your own scans.');
      setScan(which, 'Demo case (synthetic)', parseScan('demo.ply', await r.arrayBuffer()));
    }
    state.fdi = 46;
    resetDesign();
  });
  renderPanel(); look('top');
}
async function openFile(which: Jaw, file: File) {
  await busy(`Opening ${file.name}`, async () => {
    const mesh = parseScan(file.name, await file.arrayBuffer());
    // The demo's other jaw does not belong to this patient.
    const other: Jaw = which === 'lower' ? 'upper' : 'lower', o = state.scans[other];
    if (o?.name.startsWith('Demo')) { viewer.scene.remove(o.view); delete state.scans[other]; }
    setScan(which, file.name, mesh);
    resetDesign();
  });
  renderPanel(); look('top');
}
async function detect(click: T.Vector3) {
  const scan = jawScan()!;
  await busy('Finding the margin', () => {
    const found = detectMargin(scan.mesh, scan.query, click);
    remember();
    state.points = sortLoop(found, state.up);
    state.detecting = false;
  });
  marginChanged();
}
function marginChanged() {
  dropCrown(); state.axis = null;
  retrace(); paintUndercuts(); renderPanel();
}
const axis = () => state.axis ?? marginNormal(state.loop, state.up);

function paintUndercuts() {
  axisArrow.clear();
  for (const which of ['lower', 'upper'] as Jaw[]) {
    const s = state.scans[which];
    if (!s) continue;
    const c = s.view.geometry.getAttribute('color') as T.BufferAttribute, n = s.view.geometry.getAttribute('normal');
    const on = state.step === 'direction' && which === jaw() && state.loop.length > 0;
    const z = on ? axis() : null, mid = on ? centroid(state.loop) : null;
    const reach = on ? Math.max(...state.loop.map((p) => p.distanceTo(mid!))) : 0, p = new T.Vector3(), bad = new T.Color('#e2401f');
    for (let i = 0; i < c.count; i++) {
      let colour = SCAN;
      if (z && mid) {
        p.fromArray(s.mesh.positions, i * 3).sub(mid);
        const h = p.dot(z);
        if (h > 0.3 && h < 12 && p.addScaledVector(z, -h).length() < reach - 0.3 && n.getX(i) * z.x + n.getY(i) * z.y + n.getZ(i) * z.z < -0.02) colour = bad;
      }
      colour.toArray(c.array, i * 3);
    }
    c.needsUpdate = true;
    if (z && mid) axisArrow.add(new T.ArrowHelper(z, mid.clone().addScaledVector(z, 6), 9, '#ffffff', 2.4, 1.3));
  }
}

async function rebuild(label = 'Fitting the crown') {
  await busy(label, () => {
    if (!state.ctx) {
      const scan = jawScan()!, other = state.scans[jaw() === 'lower' ? 'upper' : 'lower'];
      const z = axis();
      state.ctx = prepareContext(scan.mesh, other?.mesh ?? null, state.loop, crownFrame(scan.mesh, state.loop, z), state.fdi);
    }
    const crown = buildCrown(state.ctx, state.params, state.sculpt);
    if (crownView) { viewer.scene.remove(crownView); crownView.geometry.dispose(); }
    state.crown = crown;
    crownView = viewer.makeMesh(crown.mesh, CROWN);
    crownView.matrixAutoUpdate = false;
    crownView.matrix.copy(state.ctx.frame);
    viewer.scene.add(crownView);
    paintHeat();
  });
  refreshVisibility();
}

/* ---------- sculpting ---------- */
const neighboursOf = (i: number): number[] => {
  const pole = OUTER - 1;
  if (i === pole) return Array.from({ length: NU }, (_, k) => pole - NU + k);
  const j = Math.floor(i / NU), k = i % NU;
  return [j * NU + ((k + 1) % NU), j * NU + ((k + NU - 1) % NU), i - NU, i + NU >= pole ? pole : i + NU];
};
function sculptAt(p: Pointer) {
  const hit = viewer.pick(p, [crownView!]);
  if (!hit || !state.crown || hit.object !== crownView) return;
  const g = crownView.geometry, pos = g.getAttribute('position') as T.BufferAttribute, nor = g.getAttribute('normal');
  const c = crownView.worldToLocal(hit.point.clone()), v = new T.Vector3(), d = new T.Vector3(), q = new T.Vector3();
  const moves: [number, T.Vector3][] = [], push = new T.Vector3();
  const inBrush: [number, number][] = [];
  // The first rings stay put, so that the margin keeps its shape.
  for (let i = NU * 3; i < OUTER; i++) {
    const r = v.fromBufferAttribute(pos, i).distanceTo(c);
    if (r > state.brush) continue;
    const w = (1 - (r / state.brush) ** 2) ** 2;
    inBrush.push([i, w]);
    push.addScaledVector(q.fromBufferAttribute(nor, i), w);
  }
  push.normalize();
  for (const [i, w] of inBrush) {
    if (state.tool === 'smooth') {
      d.set(0, 0, 0);
      const n = neighboursOf(i);
      for (const j of n) d.add(q.fromBufferAttribute(pos, j));
      d.divideScalar(n.length).sub(v.fromBufferAttribute(pos, i)).multiplyScalar(w * 0.6);
    } else d.copy(push).multiplyScalar(w * state.strength * (state.tool === 'add' ? 1 : -1));
    moves.push([i, d.clone()]);
  }
  for (const [i, m] of moves) {
    pos.setXYZ(i, pos.getX(i) + m.x, pos.getY(i) + m.y, pos.getZ(i) + m.z);
    state.sculpt[i * 3] += m.x; state.sculpt[i * 3 + 1] += m.y; state.sculpt[i * 3 + 2] += m.z;
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.boundsTree!.refit();
}

/* ---------- heatmaps ---------- */
type Stops = [number, string][];
const RAMP: Record<HeatMode, { title: string; stops: () => Stops; note: string }> = {
  occlusal: { title: 'Distance to opposing teeth', stops: () => [[-0.1, '#c0201a'], [0, '#ee7d2b'], [0.1, '#f4cf4a'], [0.3, '#59b5a6'], [0.6, '#f7f5ee']], note: 'Red: too high' },
  proximal: { title: 'Distance to neighbours', stops: () => [[-0.1, '#c0201a'], [0, '#ee7d2b'], [0.1, '#f4cf4a'], [0.3, '#59b5a6'], [0.6, '#f7f5ee']], note: 'Red: overlap' },
  thickness: { title: 'Wall thickness', stops: () => { const m = state.params.minThickness; return [[m - 0.3, '#c0201a'], [m - 0.02, '#ee7d2b'], [m + 0.1, '#f4cf4a'], [m + 0.6, '#59b5a6'], [m + 1.4, '#f7f5ee']]; }, note: 'Red: too thin' },
};
function paintHeat() {
  const legend = $('#legend'), mode = state.heat;
  const show = !!crownView && mode !== 'none' && (state.step === 'crown' || state.step === 'export') && !(mode === 'occlusal' && !state.ctx?.antagonist);
  legend.hidden = !show;
  if (!crownView || !state.crown || !state.ctx) return;
  const c = crownView.geometry.getAttribute('color') as T.BufferAttribute;
  for (let i = 0; i < c.count; i++) CROWN.toArray(c.array, i * 3);
  if (show) {
    const r = RAMP[mode], stops = r.stops().map(([v, h]) => [v, new T.Color(h)] as const), mix = new T.Color();
    measure(state.ctx, state.crown, mode).forEach((v, i) => {
      if (Number.isNaN(v)) return;
      let k = 0;
      while (k < stops.length && v > stops[k][0]) k++;
      if (k === 0) mix.copy(stops[0][1]);
      else if (k === stops.length) mix.copy(stops[k - 1][1]);
      else mix.lerpColors(stops[k - 1][1], stops[k][1], (v - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]));
      mix.toArray(c.array, i * 3);
    });
    const s = r.stops();
    legend.innerHTML = `${r.title} (mm)<i style="background:linear-gradient(90deg,${s.map((e) => e[1]).join()})"></i><div><span>${s[0][0].toFixed(1)}</span><span>${r.note}</span><span>${s[4][0].toFixed(1)}</span></div>`;
  }
  c.needsUpdate = true;
}

/* ---------- views and visibility ---------- */
function look(which: string) {
  const scan = jawScan() ?? state.scans.lower ?? state.scans.upper;
  if (!scan) return;
  const close = state.loop.length > 0, up = state.up;
  const target = close ? centroid(state.loop) : scan.view.geometry.boundingBox?.getCenter(new T.Vector3()) ?? (scan.view.geometry.computeBoundingBox(), scan.view.geometry.boundingBox!.getCenter(new T.Vector3()));
  const size = close ? 30 : 78;
  const mid = centroid([...sample(scan.mesh)]), out = target.clone().sub(mid);
  out.addScaledVector(up, -out.dot(up));
  // Farther from the middle than this, "out" is a usable cheek direction.
  const front = openEnd(scan.mesh, up);
  if (!close || out.length() < 2) out.copy(front);
  const z = state.fdi < 30 && jawScan() ? up.clone().negate() : up;
  if (which === 'top') viewer.look(target, up, close ? out : front, size);
  else if (which === 'front') viewer.look(target, front, z, size);
  else viewer.look(target, which === 'cheek' ? out : out.clone().negate().addScaledVector(up, 0.4 * out.length()), z, size);
}
function* sample(m: TriMesh) { for (let i = 0; i < m.positions.length; i += 300) yield new T.Vector3().fromArray(m.positions, i); }
/** Towards the incisors: opposite the widest gap seen from the middle, which is the throat side. */
function openEnd(m: TriMesh, up: T.Vector3): T.Vector3 {
  const pts = [...sample(m)], c = new T.Box3().setFromPoints(pts).getCenter(new T.Vector3()), [x, y] = basis(up);
  const angles = pts.map((p) => { p.sub(c); return Math.atan2(p.dot(y), p.dot(x)); }).sort((p, q) => p - q);
  let widest = 0, at = 0;
  angles.forEach((v, i) => {
    const w = i + 1 < angles.length ? angles[i + 1] - v : angles[0] + 2 * Math.PI - v;
    if (w > widest) { widest = w; at = v + w / 2; }
  });
  if (widest < 0.2) return new T.Vector3(0, 1, 0).addScaledVector(up, -up.y).normalize();
  return x.multiplyScalar(-Math.cos(at)).addScaledVector(y, -Math.sin(at));
}
/** Names of the -x and +x sides of the crown. Only a full arch shows for certain which is mesial. */
function sideNames(): [string, string] {
  const scan = jawScan()!, f = state.ctx!.frame, up = state.up, front = openEnd(scan.mesh, up);
  const pts = [...sample(scan.mesh)], c = new T.Box3().setFromPoints(pts).getCenter(new T.Vector3()), side = new T.Vector3().crossVectors(front, up);
  const reach = (d: T.Vector3) => Math.max(...pts.map((p) => p.clone().sub(c).dot(d)));
  if (reach(side) < 20) return ['Contact, one side', 'Contact, other side'];
  const incisors = c.clone().addScaledVector(front, reach(front));
  const x = new T.Vector3().setFromMatrixColumn(f, 0), to = incisors.sub(new T.Vector3().setFromMatrixPosition(f));
  return x.dot(to) > 0 ? ['Distal contact', 'Mesial contact'] : ['Mesial contact', 'Distal contact'];
}
function refreshVisibility() {
  const hideOther = state.step === 'margin' || state.step === 'direction';
  for (const which of ['lower', 'upper'] as Jaw[]) {
    const s = state.scans[which];
    if (s) s.view.visible = !state.hidden[which] && !(hideOther && which !== jaw());
  }
  if (crownView) crownView.visible = !state.hidden.crown && !hideOther && state.step !== 'scans';
  if (line) line.visible = state.step !== 'scans' && state.step !== 'export' && !state.cut;
  axisArrow.visible = state.step === 'direction';
  handles.visible = state.step === 'margin';
  document.querySelectorAll<HTMLElement>('[data-layer]').forEach((b) => {
    const k = b.dataset.layer!;
    b.setAttribute('aria-pressed', String(k === 'cut' ? state.cut : !state.hidden[k as Jaw]));
  });
  $('#cutbar').hidden = !state.cut;
  // Cut across the arch through the crown.
  if (state.ctx) {
    const f = state.ctx.frame, x = new T.Vector3().setFromMatrixColumn(f, 0), o = new T.Vector3().setFromMatrixPosition(f);
    o.addScaledVector(x, Number($<HTMLInputElement>('#cut').value));
    viewer.cutPlane.setFromNormalAndCoplanarPoint(x.negate(), o);
  }
  const planes = state.cut && state.ctx ? [viewer.cutPlane] : null;
  for (const m of [state.scans.lower?.view, state.scans.upper?.view, crownView]) if (m && m.material.clippingPlanes !== planes) { m.material.clippingPlanes = planes; m.material.needsUpdate = true; }
  viewer.setClipping(!!planes);
}

/* ---------- panel ---------- */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const NAMES = ['', 'central incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar', 'second molar', 'third molar'];
const canOpen = (s: Step) => s === 'scans' || (s === 'margin' ? !!jawScan() : state.loop.length > 0);

interface Slider { key: keyof CrownParams; label: string; min: number; max: number; step: number; unit: string }
const SHAPE: Slider[] = [
  { key: 'height', label: 'Height', min: 0.8, max: 1.2, step: 0.01, unit: '%' },
  { key: 'width', label: 'Width along the arch', min: 0.8, max: 1.2, step: 0.01, unit: '%' },
  { key: 'depth', label: 'Depth, cheek to tongue', min: 0.8, max: 1.2, step: 0.01, unit: '%' },
  { key: 'rotation', label: 'Rotation', min: -25, max: 25, step: 0.5, unit: '°' },
  { key: 'shiftX', label: 'Move along the arch', min: -2, max: 2, step: 0.05, unit: ' mm' },
  { key: 'shiftY', label: 'Move towards the cheek', min: -2, max: 2, step: 0.05, unit: ' mm' },
];
const FIT: Slider[] = [
  { key: 'cementGap', label: 'Cement gap', min: 0.02, max: 0.15, step: 0.005, unit: ' mm' },
  { key: 'sealBand', label: 'Gap starts above margin', min: 0.5, max: 2, step: 0.1, unit: ' mm' },
  { key: 'minThickness', label: 'Minimum thickness', min: 0.4, max: 2, step: 0.05, unit: ' mm' },
  { key: 'occlusalGap', label: 'Space to opposing teeth', min: -0.1, max: 0.5, step: 0.01, unit: ' mm' },
  { key: 'proximalGap', label: 'Space to neighbours', min: -0.05, max: 0.2, step: 0.01, unit: ' mm' },
];
const show = (s: Slider, v: number) => (s.unit === '%' ? `${Math.round(v * 100)}%` : `${v.toFixed(s.step < 0.01 ? 3 : s.step < 0.1 ? 2 : 1)}${s.unit}`);
const slider = (s: Slider) => `<label class="field"><span>${s.label}<output>${show(s, state.params[s.key] as number)}</output></span><input type="range" id="p-${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${state.params[s.key]}"></label>`;
const tick = (key: keyof CrownParams, label: string) => `<label class="tick"><input type="checkbox" id="p-${key}" ${state.params[key] ? 'checked' : ''}>${label}</label>`;
const choice = (attr: string, items: [string, string][], now: string) => `<div class="row">${items.map(([v, l]) => `<button data-${attr}="${v}" aria-pressed="${v === now}">${l}</button>`).join('')}</div>`;

const PANELS: Record<Step, () => string> = {
  scans: () => `<h2>Tooth and scans</h2>
    <label class="field">Tooth to restore (FDI)<select id="fdi">${[1, 2, 4, 3].map((q) => `<optgroup label="${q < 3 ? 'Upper' : 'Lower'} ${q === 1 || q === 4 ? 'right' : 'left'}">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${q}${n}" ${q * 10 + n === state.fdi ? 'selected' : ''}>${q}${n} ${NAMES[n]}</option>`).join('')}</optgroup>`).join('')}</select></label>
    ${(['lower', 'upper'] as Jaw[]).map((w) => `<label class="field"><span>${w === 'lower' ? 'Lower' : 'Upper'} jaw</span><small>${state.scans[w] ? `${esc(state.scans[w]!.name)}, ${(state.scans[w]!.mesh.indices.length / 3).toLocaleString()} triangles` : 'No scan'}</small><input type="file" id="file-${w}" accept=".stl,.ply,.obj"></label>`).join('')}
    <p>STL, PLY or OBJ in millimetres. Both jaws must be exported in bite position. Files stay on this device.</p>
    <div class="row"><button id="demo">Load demo case</button></div>`,
  margin: () => `<h2>Mark the margin on ${state.fdi}</h2>
    <div class="row"><button id="detect" aria-pressed="${state.detecting}">Find automatically</button></div>
    <p>${state.detecting ? 'Click the top of the prepared tooth.' : `${state.points.length} points${state.points.length < 4 ? `. Add ${4 - state.points.length} more to close the line.` : '. Check the line all the way round and drag any point that is off.'}`}</p>
    <div class="row"><button id="undo" ${marginUndo.length ? '' : 'disabled'}>Undo</button><button id="clear" ${state.points.length ? '' : 'disabled'}>Clear</button></div>`,
  direction: () => `<h2>Insertion direction</h2>
    <p>The path the crown slides on. Red areas are undercuts, which will be filled with cement.</p>
    <div class="row"><button id="fromview">Use this view</button><button id="autoaxis" ${state.axis ? '' : 'disabled'}>Automatic</button></div>
    <p>To set it by eye, turn the model until you look straight down the prepared tooth and see all of the margin, then choose Use this view.</p>
    <p id="tilt"></p>`,
  crown: () => `<h2>Crown ${state.fdi}</h2>
    <h3>Colour map</h3>${choice('heat', [['occlusal', 'Bite'], ['proximal', 'Neighbours'], ['thickness', 'Thickness'], ['none', 'Off']], state.heat)}
    <h3>Sculpt</h3>${choice('tool', [['none', 'Turn view'], ['add', 'Add'], ['remove', 'Remove'], ['smooth', 'Smooth']], state.tool)}
    <label class="field"><span>Brush size<output>${state.brush.toFixed(1)} mm</output></span><input type="range" id="brush" min="0.5" max="4" step="0.1" value="${state.brush}"></label>
    <label class="field"><span>Strength<output>${state.strength.toFixed(2)} mm</output></span><input type="range" id="strength" min="0.01" max="0.15" step="0.01" value="${state.strength}"></label>
    <div class="row"><button id="undo" ${sculptUndo.length ? '' : 'disabled'}>Undo stroke</button><button id="nosculpt" ${state.sculpt.some((v) => v !== 0) ? '' : 'disabled'}>Clear sculpting</button></div>
    <h3>Shape</h3>${SHAPE.map(slider).join('')}
    <h3>Fit</h3>${FIT.map(slider).join('')}
    ${tick('adaptOcclusion', 'Trim to opposing teeth')}${tick('adaptNeighbours', 'Trim to neighbours')}${tick('enforceThickness', 'Keep minimum thickness')}
    <div class="row"><button id="defaults">Reset shape and fit</button></div>`,
  export: () => {
    if (!state.ctx || !state.crown) return '<h2>Check and export</h2><p>No crown yet.</p>';
    const sides = sideNames(), r = report(state.ctx, state.crown), min = state.params.minThickness, mm = (v: number | null) => (v === null ? 'None found' : `${(Math.abs(v) < 0.005 ? 0 : v).toFixed(2)} mm`);
    const contact = (v: number | null) => v !== null && v > -0.08 && v < 0.12;
    const rows: [string, string, boolean, string][] = [
      ['Solid', r.watertight ? 'Closed' : 'Has holes', r.watertight, 'Needed for milling and printing.'],
      ['Thinnest wall', mm(r.minThickness), r.minThickness >= min - 0.02, `Setting is ${min.toFixed(2)} mm. The outer 1.2 mm at the margin is not counted.`],
      ['Tightest inside fit', mm(r.minGap), r.minGap > -0.03, `Below zero means the crown touches the prep. Average gap ${r.meanGap.toFixed(2)} mm.`],
      ['Bite', state.ctx.antagonist ? mm(r.occlusal) : 'No opposing scan', state.ctx.antagonist ? contact(r.occlusal) : false, 'Closest distance to the opposing teeth. Below zero is too high.'],
      [sides[0], mm(r.mesialDistal[0]), contact(r.mesialDistal[0]), 'Closest distance to the neighbouring tooth.'],
      [sides[1], mm(r.mesialDistal[1]), contact(r.mesialDistal[1]), 'Closest distance to the neighbouring tooth.'],
      ['Undercuts', `${r.undercutArea.toFixed(1)} mm²`, r.undercutArea < 3, 'Filled with cement in this design.'],
    ];
    const bad = rows.filter((e) => !e[2]).length;
    return `<h2>${bad ? `${bad} thing${bad > 1 ? 's' : ''} to look at` : 'All checks pass'}</h2>
      <ul class="checks">${rows.map(([a, b, ok, c]) => `<li class="${ok ? '' : 'bad'}"><div><span>${a}</span><b>${b}${ok ? '' : ' (check)'}</b></div><small>${c}</small></li>`).join('')}</ul>
      <div class="row"><button class="go" id="stl" ${r.watertight ? '' : 'disabled'}>Download STL</button></div>
      <p>${r.volume.toFixed(0)} mm³. The file keeps the position of the scans. These checks do not replace a trial fit.</p>`;
  },
};
const HINTS: Record<Step, () => string> = {
  scans: () => 'Drag to turn, scroll to zoom, right-drag to move.',
  margin: () => (state.detecting ? 'Click the top of the prepared tooth.' : 'Click to add a point. Drag a point to move it. Right-click or Alt-click a point to delete it.'),
  direction: () => '',
  crown: () => (state.tool === 'none' ? '' : 'Drag on the crown to sculpt. Drag beside it to turn the view.'),
  export: () => '',
};

function renderPanel() {
  const i = STEPS.findIndex((s) => s[0] === state.step), panel = $('#panel'), scroll = panel.scrollTop, focus = document.activeElement?.id;
  $('#steps').innerHTML = STEPS.map(([k, l]) => `<button data-step="${k}" ${k === state.step ? 'aria-current="step"' : ''} ${canOpen(k) ? '' : 'disabled'}>${l}</button>`).join('');
  panel.innerHTML = PANELS[state.step]();
  panel.scrollTop = scroll;
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  if (state.step === 'direction' && state.loop.length) {
    const t = T.MathUtils.radToDeg(axis().angleTo(marginNormal(state.loop, state.up)));
    $('#tilt').textContent = `Tilted ${t.toFixed(1)}° from the automatic direction.`;
  }
  $('#hint').textContent = HINTS[state.step]();
  $<HTMLButtonElement>('#back').disabled = i === 0;
  const next = STEPS[i + 1];
  $('#next').hidden = !next;
  $<HTMLButtonElement>('#next').disabled = !next || !canOpen(next[0]);
}

async function go(step: Step) {
  if (!canOpen(step)) return;
  const before = state.step;
  state.step = step; state.detecting = step === 'margin' && state.points.length === 0; state.tool = 'none';
  retrace(); paintUndercuts();
  if ((step === 'crown' || step === 'export') && !state.crown) await rebuild();
  paintHeat(); refreshVisibility(); renderPanel();
  $('#panel').scrollTop = 0;
  if (step === 'crown' && before !== 'export') look('cheek');
  if (step === 'direction') look('cheek');
}

/* ---------- events ---------- */
let timer = 0;
const later = () => { clearTimeout(timer); timer = window.setTimeout(() => void rebuild().then(() => { if (state.step === 'export') renderPanel(); }), 140); };

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b || b.disabled) return;
  const d = b.dataset, i = STEPS.findIndex((s) => s[0] === state.step);
  if (d.step) void go(d.step as Step);
  else if (d.view) look(d.view);
  else if (d.layer) {
    if (d.layer === 'cut') { state.cut = !state.cut; if (state.cut && !state.ctx) { state.cut = false; message('The cut view needs a crown. Finish the margin first.'); } }
    else { const k = d.layer as keyof typeof state.hidden; state.hidden[k] = !state.hidden[k]; }
    refreshVisibility();
  } else if (d.heat) { state.heat = d.heat as HeatMode; paintHeat(); renderPanel(); }
  else if (d.tool) { state.tool = d.tool as Tool; renderPanel(); }
  else switch (b.id) {
    case 'back': void go(STEPS[i - 1][0]); break;
    case 'next': void go(STEPS[i + 1][0]); break;
    case 'demo': void loadDemo(); break;
    case 'detect': state.detecting = !state.detecting; renderPanel(); break;
    case 'undo': undo(); break;
    case 'clear': remember(); state.points = []; marginChanged(); break;
    case 'fromview': {
      const v = viewer.towardsViewer;
      if (v.angleTo(marginNormal(state.loop, state.up)) > Math.PI / 4) { message('This view is more than 45° off the prepared tooth. Look down onto it first.'); break; }
      message(); state.axis = v; dropCrown(); paintUndercuts(); renderPanel(); break;
    }
    case 'autoaxis': state.axis = null; dropCrown(); paintUndercuts(); renderPanel(); break;
    case 'nosculpt': rememberSculpt(); state.sculpt = new Float32Array(OUTER * 3); void rebuild(); renderPanel(); break;
    case 'defaults': state.params = { ...DEFAULTS }; void rebuild(); renderPanel(); break;
    case 'stl': void busy('Writing the file', () => saveFile(`crown-${state.fdi}.stl`, new Blob([toBinarySTL(transformed(state.crown!.mesh, state.ctx!.frame))], { type: 'model/stl' }))); break;
  }
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'cut') return refreshVisibility();
  if (t.id === 'brush' || t.id === 'strength') {
    state[t.id] = Number(t.value);
    t.parentElement!.querySelector('output')!.textContent = `${Number(t.value).toFixed(t.id === 'brush' ? 1 : 2)} mm`;
  } else if (t.id.startsWith('p-')) {
    const key = t.id.slice(2) as keyof CrownParams, s = [...SHAPE, ...FIT].find((q) => q.key === key);
    (state.params as unknown as Record<string, number | boolean>)[key] = t.type === 'checkbox' ? t.checked : Number(t.value);
    if (s) t.parentElement!.querySelector('output')!.textContent = show(s, Number(t.value));
    later();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'fdi') { state.fdi = toothFor(Number(t.value)) && Number(t.value); resetDesign(); refreshVisibility(); renderPanel(); }
  if (t.id.startsWith('file-') && t.files?.[0]) void openFile(t.id.slice(5) as Jaw, t.files[0]);
});
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });

renderPanel();
void loadDemo();
