/**
 * Small parametric tooth library.
 *
 * A tooth is the surface |rho|^n + zeta^n = 1, where rho is the normalised distance from
 * the long axis (superellipse outline, tapered with height) and zeta = z / top(u, v).
 * `top` carries the cusps and fissures. Axes: x mesiodistal, y buccal, z occlusal.
 */
export type ToothKind = 'incisor' | 'canine' | 'premolar' | 'molar';

export interface ToothShape {
  kind: ToothKind;
  /** Mesiodistal width, buccolingual depth, height above the gum (mm). */
  md: number;
  bl: number;
  h: number;
}

interface Traits { n: number; outline: number; cusps: [number, number, number, number][] }
// cusps: u, v, height, spread
const TRAITS: Record<ToothKind, Traits> = {
  incisor: { n: 3.6, outline: 2.3, cusps: [] },
  canine: { n: 3, outline: 2.2, cusps: [] },
  premolar: { n: 3, outline: 2.4, cusps: [[0, 0.52, 2, 0.36], [0, -0.52, 1.5, 0.34]] },
  molar: {
    n: 3.2, outline: 2.9,
    cusps: [[-0.44, 0.5, 1.8, 0.31], [0.44, 0.5, 1.8, 0.31], [-0.44, -0.5, 1.65, 0.31], [0.44, -0.5, 1.65, 0.31]],
  },
};

// Average adult widths, depths and clinical heights by position 1..8, rounded.
const UPPER = [[8.5, 7, 9], [6.6, 6, 8.6], [7.6, 8, 9], [7.1, 9, 7.8], [6.8, 9, 7.4], [10.4, 11, 7.2], [9.8, 11, 7], [8.8, 10, 6.8]];
const LOWER = [[5.3, 5.8, 8.6], [5.8, 6, 8.6], [6.9, 7.4, 9], [7, 7.8, 7.8], [7.1, 8.3, 7.5], [11.2, 10.3, 7.2], [10.5, 10.1, 7], [10, 9.5, 6.8]];

export const isUpper = (fdi: number) => fdi < 30;
export function toothFor(fdi: number): ToothShape {
  const pos = fdi % 10, quadrant = Math.floor(fdi / 10);
  if (quadrant < 1 || quadrant > 4 || pos < 1 || pos > 8) throw new Error(`Unknown FDI tooth number ${fdi}`);
  const [md, bl, h] = (isUpper(fdi) ? UPPER : LOWER)[pos - 1];
  const kind: ToothKind = pos <= 2 ? 'incisor' : pos === 3 ? 'canine' : pos <= 5 ? 'premolar' : 'molar';
  return { kind, md, bl, h };
}

/** Occlusal surface height at normalised (u mesiodistal, v buccal). */
export function top(t: ToothShape, u: number, v: number): number {
  if (t.kind === 'incisor') return t.h;
  if (t.kind === 'canine') return t.h - 2.1 * (Math.sqrt(u * u + 0.02) - 0.14);
  let z = 0, highest = 0;
  for (const [cu, cv, a, s] of TRAITS[t.kind].cusps) {
    highest = Math.max(highest, a);
    z += a * Math.exp(-((u - cu) ** 2 + (v - cv) ** 2) / (2 * s * s));
  }
  z -= 0.35 * Math.exp(-((v / 0.09) ** 2)) * Math.exp(-((u / 0.6) ** 4));
  if (t.kind === 'molar') z -= 0.3 * Math.exp(-((u / 0.08) ** 2)) * Math.exp(-((v / 0.75) ** 4));
  return t.h - highest + z;
}

/** Half-width factors and buccal shift at relative height zeta. */
function section(kind: ToothKind, zeta: number): [number, number, number] {
  const z = Math.min(Math.max(zeta, 0), 1);
  const belly = 1 - 1.1 * (z - 0.5) ** 2 * (z < 0.5 ? 0.62 : 0.3);
  if (kind === 'incisor') return [0.8 + 0.2 * Math.min(1, z * 1.6), 1 - 0.74 * z, 0.18 * z];
  if (kind === 'canine') return [belly, 1 - 0.62 * z, 0.12 * z];
  return [belly, belly, 0];
}

/** Implicit value: negative inside, about millimetres close to the surface. */
export function toothField(t: ToothShape, x: number, y: number, z: number): number {
  const { n, outline } = TRAITS[t.kind], a = t.md / 2, b = t.bl / 2;
  let zeta = Math.max(z, 0) / t.h, u = 0, v = 0;
  for (let i = 0; i < 3; i++) {
    const [ta, tb, shift] = section(t.kind, zeta);
    u = x / (a * ta);
    v = (y - shift * b) / (b * tb);
    const lim = Math.max(1, Math.hypot(u, v));
    zeta = Math.max(z, 0) / top(t, u / lim, v / lim);
  }
  const rho = (Math.abs(u) ** outline + Math.abs(v) ** outline) ** (1 / outline);
  return ((rho ** n + zeta ** n) ** (1 / n) - 1) * Math.min(a, b);
}

/** Point on the tooth surface in the compass direction phi; alpha 0 = cervix, 1 = tip of the axis. */
export function toothPoint(t: ToothShape, phi: number, alpha: number): [number, number, number] {
  const { n, outline } = TRAITS[t.kind], a = t.md / 2, b = t.bl / 2;
  const dir = Math.atan2(Math.sin(phi) / b, Math.cos(phi) / a);
  const c = Math.cos(dir), s = Math.sin(dir);
  const r = (Math.abs(c) ** outline + Math.abs(s) ** outline) ** (-1 / outline);
  const ang = (alpha * Math.PI) / 2;
  const rho = alpha >= 1 ? 0 : Math.cos(ang) ** (2 / n), zeta = Math.sin(ang) ** (2 / n);
  const u = rho * r * c, v = rho * r * s;
  const [ta, tb, shift] = section(t.kind, zeta);
  return [u * a * ta, v * b * tb + shift * b, zeta * top(t, u, v)];
}
