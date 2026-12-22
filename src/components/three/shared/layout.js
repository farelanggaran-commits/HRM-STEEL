/** Palet warna & konstanta tata letak bersama untuk seluruh komponen 3D (sinkron 01-design-system.md & 03-3d-scene-rules.md). */

export const C = {
  floor: '#0B0F19',
  pad: '#141C2B',
  concrete: '#161F30',
  concreteTop: '#1B2538',
  concreteDark: '#0F172A',
  slate900: '#0F172A',
  slate800: '#1E293B',
  slate700: '#334155',
  slate600: '#475569',
  slate500: '#64748B',
  slate400: '#94A3B8',
  slate300: '#CBD5E1',
  slate200: '#94A3B8',
  metal: '#CBD5E1',
  white: '#E2E8F0',
  steelBrushed: '#CBD5E1',
  steelCast: '#64748B',
  housing: '#5B6B82',
  furnaceSlate: '#334155',
  furnaceUpper: '#94A3B8',
  refractory: '#78716C',
  refractoryHot: '#9A3412',
  orange: '#F97316',
  orangeLight: '#FF5A1F',
  water: '#0EA5E9',
  waterDark: '#0284C7',
  waterLight: '#38BDF8',
  tankSteel: '#3B4656',
  coolingClad: '#333F50',
  motor: '#2B4C7E',
  gas: '#EAB308',
  craneYellow: '#D97706',
  craneOrange: '#F97316',
  billet: '#475569',
  asphalt: '#1E293B',
  foliage: '#4B6B58',
  foliageDark: '#365242',
};

/** Ketinggian fondasi beton bertingkat (nol z-fighting & nol celah melayang). */
export const BASE_SLAB_Y = 0.12;
export const PLINTH_Y = 0.22;

/** Ketinggian sumbu jalur produksi (pusat penampang billet). */
export const LINE_Y = 0.95;
/** Ketinggian sumbu roller table. */
export const ROLLER_Y = 0.68;

/** Posisi 7 stand rolling mill (sumbu X). */
export const STANDS = [
  { id: 'R1', x: -5.0, besar: true },
  { id: 'R2', x: -3.0, besar: true },
  { id: 'R3', x: -1.0, besar: true },
  { id: 'F1', x: 2.0, besar: false },
  { id: 'F2', x: 3.6, besar: false },
  { id: 'F3', x: 5.2, besar: false },
  { id: 'F4', x: 6.8, besar: false },
];
export const STAND_WIDTH = { besar: 1.1, kecil: 0.8 };

/** Rentang X yang ditempati peralatan pada jalur utama (tanpa roller table). */
export const LINE_OBSTACLES = [
  [-23.5, -14.5], // reheating furnace
  [-11.5, -8.5], // descaler
  ...STANDS.map((s) => {
    const w = s.besar ? STAND_WIDTH.besar : STAND_WIDTH.kecil;
    return [s.x - w / 2, s.x + w / 2];
  }),
  [0.15, 0.85], // crop shear
  [8.4, 9.6], // quench box
];

/** Bagi jalur [start, end] menjadi segmen roller table di antara peralatan. */
export function lineSegments(start, end, obstacles = LINE_OBSTACLES, minLen = 0.35) {
  const sorted = [...obstacles].sort((a, b) => a[0] - b[0]);
  const segs = [];
  let cursor = start;
  for (const [a, b] of sorted) {
    if (b <= cursor || a >= end) continue;
    if (a - cursor >= minLen) segs.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (end - cursor >= minLen) segs.push([cursor, end]);
  return segs;
}

/** Interpolasi linear sepotong-sepotong. */
export function piecewise(x, points) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
}
