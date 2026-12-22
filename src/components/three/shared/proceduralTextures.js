import * as THREE from 'three';

/**
 * proceduralTextures.js
 * ---------------------------------------------------------------------------
 * Generator tekstur PBR multi-channel 100% prosedural (CanvasTexture, offline,
 * tanpa aset eksternal) dengan caching singleton & disposal bersih.
 *
 * Channel yang dihasilkan:
 * - map (SRGBColorSpace): variasi warna/agregat/seam/bata tahan api/marka.
 * - roughnessMap (NoColorSpace): variasi kekasaran realistis (anti-plastik).
 * - bumpMap (NoColorSpace): mikro-relief pori beton, guratan bubut, baja cor,
 *   goresan mikro cat industri, kerak oksida (mill scale), & nat bata refraktori.
 * - emissiveMap (SRGBColorSpace): peta bara pijar billet berkerak mill scale.
 * ---------------------------------------------------------------------------
 */

const CACHE = {};
const BASE_CANVAS_CACHE = {};
let currentAnisotropy = 4;

/**
 * Mengatur anisotropy terukur secara global pada seluruh CanvasTexture prosedural
 * (desktop: min(8, maxAnisotropy), mobile: min(4, maxAnisotropy)) tanpa membangun ulang canvas.
 */
export function setProceduralTextureAnisotropy(aniso) {
  const clamped = Math.max(1, Math.min(16, Math.round(aniso || 4)));
  if (clamped === currentAnisotropy) return;
  currentAnisotropy = clamped;
  for (const key of Object.keys(CACHE)) {
    if (key === 'aoRect' || key === 'aoRadial') continue;
    const entry = CACHE[key];
    if (!entry) continue;
    if (entry.isTexture) {
      entry.anisotropy = clamped;
      entry.needsUpdate = true;
    } else if (typeof entry === 'object') {
      for (const [chName, ch] of Object.entries(entry)) {
        if (ch && ch.isTexture) {
          ch.anisotropy = chName === 'bumpMap' ? Math.min(4, clamped) : clamped;
          ch.needsUpdate = true;
        }
      }
    }
  }
}

/** PRNG deterministik ringan (Mulberry32) agar tekstur konsisten tiap reload. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function configureTexture(
  canvas,
  { isColor = false, repeat = [1, 1], wrap = THREE.RepeatWrapping, anisotropy } = {},
) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy ?? currentAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Bersihkan seluruh CanvasTexture yang di-cache secara aman (manajemen disposal GPU). */
export function disposeProceduralTextures() {
  for (const key of Object.keys(CACHE)) {
    const entry = CACHE[key];
    if (!entry) continue;
    if (entry.isTexture) {
      entry.dispose();
    } else if (typeof entry === 'object') {
      for (const ch of Object.values(entry)) {
        if (ch && typeof ch.dispose === 'function') ch.dispose();
      }
    }
    delete CACHE[key];
  }
}

/**
 * 1. Lantai & Plinth Beton Industrial Gelap (map + roughnessMap + bumpMap)
 * Canvas 256×256 di-bake SEKALI lalu dipakai ulang untuk semua variasi repeatX/repeatY.
 */
export function getConcreteTextures(repeatX = 12, repeatY = 4) {
  const key = `concrete_${repeatX}_${repeatY}`;
  if (CACHE[key]) return CACHE[key];

  let base = BASE_CANVAS_CACHE.concrete;
  if (!base) {
    const S = 256;
    const rand = mulberry32(104501);
    const [cMap, gMap] = makeCanvas(S, S);
    const [cRough, gRough] = makeCanvas(S, S);
    const [cBump, gBump] = makeCanvas(S, S);

    gMap.fillStyle = '#1B2435';
    gMap.fillRect(0, 0, S, S);
    gRough.fillStyle = '#E2E2E2'; // ~0.89 matte beton
    gRough.fillRect(0, 0, S, S);
    gBump.fillStyle = '#808080';
    gBump.fillRect(0, 0, S, S);

    // Variasi bercak kelembapan & agregat beton skala sedang
    for (let i = 0; i < 24; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const r = 16 + rand() * 38;
      const v = rand() > 0.5 ? 42 : 18;
      const grd = gMap.createRadialGradient(x, y, 1, x, y, r);
      grd.addColorStop(0, `rgba(${v}, ${v + 8}, ${v + 18}, 0.16)`);
      grd.addColorStop(1, `rgba(${v}, ${v + 8}, ${v + 18}, 0)`);
      gMap.fillStyle = grd;
      gMap.fillRect(x - r, y - r, r * 2, r * 2);

      const rv = rand() > 0.5 ? 206 : 240;
      const rGrd = gRough.createRadialGradient(x, y, 1, x, y, r);
      rGrd.addColorStop(0, `rgba(${rv}, ${rv}, ${rv}, 0.28)`);
      rGrd.addColorStop(1, `rgba(${rv}, ${rv}, ${rv}, 0)`);
      gRough.fillStyle = rGrd;
      gRough.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Grain mikro beton (pori & pasir halus)
    for (let i = 0; i < 650; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const sz = 1 + rand() * 1.3;
      const dark = rand() > 0.48;
      gMap.fillStyle = dark ? 'rgba(6, 10, 20, 0.24)' : 'rgba(148, 163, 184, 0.08)';
      gMap.fillRect(x, y, sz, sz);
      gRough.fillStyle = dark ? 'rgba(248, 248, 248, 0.24)' : 'rgba(195, 195, 195, 0.20)';
      gRough.fillRect(x, y, sz, sz);
      gBump.fillStyle = dark ? 'rgba(92, 92, 92, 0.36)' : 'rgba(164, 164, 164, 0.32)';
      gBump.fillRect(x, y, sz, sz);
    }

    const drawJoint = (ctx, color, width, offset = 0) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      for (const pos of [1 + offset, S / 2 + offset]) {
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, S);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(S, pos);
        ctx.stroke();
      }
    };
    drawJoint(gMap, 'rgba(6, 10, 18, 0.72)', 1.2, 0);
    drawJoint(gMap, 'rgba(148, 163, 184, 0.12)', 0.8, 1.2);
    drawJoint(gRough, 'rgba(252, 252, 252, 0.85)', 1.6, 0);
    drawJoint(gBump, 'rgba(38, 38, 38, 0.85)', 1.5, 0);

    base = { cMap, cRough, cBump };
    BASE_CANVAS_CACHE.concrete = base;
  }

  const result = {
    map: configureTexture(base.cMap, { isColor: true, repeat: [repeatX, repeatY] }),
    roughnessMap: configureTexture(base.cRough, { isColor: false, repeat: [repeatX, repeatY] }),
    bumpMap: configureTexture(base.cBump, { isColor: false, repeat: [repeatX, repeatY] }),
  };
  CACHE[key] = result;
  return result;
}

/**
 * 2. Dek Utama Produksi (72m × 14m, X ∈ [-35.5, +36.5], Z ∈ [-6.8, +7.2])
 * Multi-channel (map + roughnessMap + bumpMap): beton gelap matte ber-grain mikro di antara
 * garis grid teknikal & marka keselamatan kuning redup, dengan patina sedikit lebih halus di zona mill.
 */
export function getMainDeckOverlayTextures() {
  if (CACHE.mainDeck) return CACHE.mainDeck;

  const W = 1024;
  const H = 256;
  const rand = mulberry32(204502);
  const [cMap, gMap] = makeCanvas(W, H);
  const [cRough, gRough] = makeCanvas(W, H);
  const [cBump, gBump] = makeCanvas(W / 2, H / 2);

  const xToPx = (x) => ((x - -35.5) / 72.0) * W;
  const zToPx = (z) => ((z - -6.8) / 14.0) * H;

  gMap.fillStyle = '#182132';
  gMap.fillRect(0, 0, W, H);
  gRough.fillStyle = '#E0E0E0'; // ~0.88 beton gelap matte
  gRough.fillRect(0, 0, W, H);
  gBump.fillStyle = '#808080';
  gBump.fillRect(0, 0, W / 2, H / 2);

  // Variasi tonal beton makro halus
  for (let i = 0; i < 42; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 18 + rand() * 44;
    const v = rand() > 0.5 ? 36 : 16;
    const grd = gMap.createRadialGradient(x, y, 2, x, y, r);
    grd.addColorStop(0, `rgba(${v}, ${v + 8}, ${v + 18}, 0.14)`);
    grd.addColorStop(1, `rgba(${v}, ${v + 8}, ${v + 18}, 0)`);
    gMap.fillStyle = grd;
    gMap.fillRect(x - r, y - r, r * 2, r * 2);

    const rv = rand() > 0.5 ? 208 : 240;
    const rGrd = gRough.createRadialGradient(x, y, 2, x, y, r);
    rGrd.addColorStop(0, `rgba(${rv}, ${rv}, ${rv}, 0.26)`);
    rGrd.addColorStop(1, `rgba(${rv}, ${rv}, ${rv}, 0)`);
    gRough.fillStyle = rGrd;
    gRough.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Grain mikro beton halus
  for (let i = 0; i < 1400; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const sz = 1 + rand() * 1.2;
    const isDark = rand() > 0.48;
    gMap.fillStyle = isDark ? 'rgba(5, 8, 16, 0.24)' : 'rgba(148, 163, 184, 0.08)';
    gMap.fillRect(x, y, sz, sz);
    gRough.fillStyle = isDark ? 'rgba(248, 248, 248, 0.22)' : 'rgba(196, 196, 196, 0.18)';
    gRough.fillRect(x, y, sz, sz);
    if (i < 800) {
      gBump.fillStyle = isDark ? 'rgba(98, 98, 98, 0.34)' : 'rgba(158, 158, 158, 0.30)';
      gBump.fillRect(x * 0.5, y * 0.5, 1.1, 1.1);
    }
  }

  // Grid sambungan beton 3m × 2.8m
  for (let x = -33; x <= 35; x += 3) {
    const px = xToPx(x);
    gMap.strokeStyle = 'rgba(6, 10, 18, 0.65)';
    gMap.lineWidth = 1.1;
    gMap.beginPath();
    gMap.moveTo(px, 0);
    gMap.lineTo(px, H);
    gMap.stroke();

    gMap.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    gMap.lineWidth = 0.7;
    gMap.beginPath();
    gMap.moveTo(px + 1.1, 0);
    gMap.lineTo(px + 1.1, H);
    gMap.stroke();

    gBump.strokeStyle = 'rgba(42, 42, 42, 0.78)';
    gBump.lineWidth = 0.9;
    gBump.beginPath();
    gBump.moveTo(px * 0.5, 0);
    gBump.lineTo(px * 0.5, H * 0.5);
    gBump.stroke();
  }
  for (const z of [-4.2, -1.4, 1.4, 4.2]) {
    const py = zToPx(z);
    gMap.strokeStyle = 'rgba(6, 10, 18, 0.60)';
    gMap.lineWidth = 1.0;
    gMap.beginPath();
    gMap.moveTo(0, py);
    gMap.lineTo(W, py);
    gMap.stroke();

    gMap.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    gMap.lineWidth = 0.7;
    gMap.beginPath();
    gMap.moveTo(0, py + 1.0);
    gMap.lineTo(W, py + 1.0);
    gMap.stroke();

    gBump.strokeStyle = 'rgba(46, 46, 46, 0.72)';
    gBump.lineWidth = 0.8;
    gBump.beginPath();
    gBump.moveTo(0, py * 0.5);
    gBump.lineTo(W * 0.5, py * 0.5);
    gBump.stroke();
  }

  // Strip jalur produksi gelap di bawah lini utama
  const stripY0 = zToPx(-2.0);
  const stripY1 = zToPx(2.0);
  gMap.fillStyle = 'rgba(6, 10, 18, 0.30)';
  gMap.fillRect(xToPx(-34.5), stripY0, xToPx(22.5) - xToPx(-34.5), stripY1 - stripY0);
  gRough.fillStyle = 'rgba(195, 195, 195, 0.25)';
  gRough.fillRect(xToPx(-34.5), stripY0, xToPx(22.5) - xToPx(-34.5), stripY1 - stripY0);

  // Patina aus/lembap halus di bawah Descaler, Rolling Mill, dan Quench (sedikit lebih reflektif/rendah roughness)
  const addWearPatch = (wx, wz, rxM, rzM, alpha, roughVal = 156) => {
    const cx = xToPx(wx);
    const cy = zToPx(wz);
    const rx = (rxM / 72.0) * W;
    const ry = (rzM / 14.0) * H;
    gMap.save();
    gMap.translate(cx, cy);
    gMap.scale(1, ry / rx);
    const grd = gMap.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    grd.addColorStop(0, `rgba(2, 6, 18, ${alpha * 1.45})`);
    grd.addColorStop(0.55, `rgba(8, 13, 26, ${alpha * 0.65})`);
    grd.addColorStop(1, 'rgba(8, 13, 26, 0)');
    gMap.fillStyle = grd;
    gMap.beginPath();
    gMap.arc(0, 0, rx, 0, Math.PI * 2);
    gMap.fill();
    gMap.restore();

    gRough.save();
    gRough.translate(cx, cy);
    gRough.scale(1, ry / rx);
    const rGrd = gRough.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    rGrd.addColorStop(0, `rgba(${roughVal}, ${roughVal}, ${roughVal}, 0.65)`);
    rGrd.addColorStop(0.65, `rgba(${roughVal + 32}, ${roughVal + 32}, ${roughVal + 32}, 0.28)`);
    rGrd.addColorStop(1, 'rgba(224, 224, 224, 0)');
    gRough.fillStyle = rGrd;
    gRough.beginPath();
    gRough.arc(0, 0, rx, 0, Math.PI * 2);
    gRough.fill();
    gRough.restore();
  };

  addWearPatch(-10.0, 0.0, 3.2, 2.5, 0.24, 148); // Descaler basah
  addWearPatch(0.8, -0.2, 8.6, 3.1, 0.28, 162); // Rolling Mill oli/emulsi
  addWearPatch(0.8, -4.4, 7.2, 2.2, 0.18, 178); // Area Gearbox/Motor
  addWearPatch(-14.2, 0.0, 2.2, 1.8, 0.18, 190); // Mulut Furnace
  addWearPatch(9.0, 0.0, 1.9, 1.7, 0.22, 145); // Quench Box

  // Koridor pejalan kaki operator & marka keselamatan kuning redup
  const walkY0 = zToPx(6.15);
  const walkY1 = zToPx(6.88);
  gMap.fillStyle = 'rgba(30, 41, 59, 0.55)';
  gMap.fillRect(xToPx(-34.6), walkY0, xToPx(27.8) - xToPx(-34.6), walkY1 - walkY0);

  gMap.strokeStyle = 'rgba(245, 158, 11, 0.54)';
  gMap.lineWidth = 1.8;
  gMap.beginPath();
  gMap.moveTo(xToPx(-34.6), zToPx(6.12));
  gMap.lineTo(xToPx(27.8), zToPx(6.12));
  gMap.stroke();

  gMap.beginPath();
  gMap.moveTo(xToPx(-34.6), zToPx(6.92));
  gMap.lineTo(xToPx(27.8), zToPx(6.92));
  gMap.stroke();

  gMap.strokeStyle = 'rgba(245, 158, 11, 0.36)';
  gMap.lineWidth = 1.4;
  gMap.beginPath();
  gMap.moveTo(xToPx(-34.6), zToPx(-6.45));
  gMap.lineTo(xToPx(27.8), zToPx(-6.45));
  gMap.stroke();

  // Garis batas zona cyan tipis (teknikal)
  gMap.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  gMap.lineWidth = 1.1;
  gMap.setLineDash([5, 4]);
  for (const zx of [-25.0, -13.0, -7.0, 9.0, 23.0]) {
    const px = xToPx(zx);
    gMap.beginPath();
    gMap.moveTo(px, zToPx(-6.3));
    gMap.lineTo(px, zToPx(6.05));
    gMap.stroke();
  }
  gMap.setLineDash([]);

  const result = {
    map: configureTexture(cMap, { isColor: true, wrap: THREE.ClampToEdgeWrapping }),
    roughnessMap: configureTexture(cRough, { isColor: false, wrap: THREE.ClampToEdgeWrapping }),
    bumpMap: configureTexture(cBump, { isColor: false, wrap: THREE.ClampToEdgeWrapping, anisotropy: 2 }),
  };
  CACHE.mainDeck = result;
  return result;
}

/**
 * 3. Komponen Logam Mesin / Machined Anisotropic Steel (128×128 single-bake)
 * Guratan melingkar/bubut halus untuk Work/Backup Rolls, Spindle, Wheel Block, & Pipa
 * agar bereaksi tajam terhadap Environment Map studio gelap.
 */
export function getBrushedSteelTextures(repeatX = 2, repeatY = 2) {
  const key = `brushed_${repeatX}_${repeatY}`;
  if (CACHE[key]) return CACHE[key];

  let base = BASE_CANVAS_CACHE.brushed;
  if (!base) {
    const S = 128;
    const rand = mulberry32(304503);
    const [cMap, gMap] = makeCanvas(S, S);
    const [cRough, gRough] = makeCanvas(S, S);
    const [cBump, gBump] = makeCanvas(S, S);

    gMap.fillStyle = '#DAE3EE';
    gMap.fillRect(0, 0, S, S);
    gRough.fillStyle = '#383838';
    gRough.fillRect(0, 0, S, S);
    gBump.fillStyle = '#808080';
    gBump.fillRect(0, 0, S, S);

    // Guratan anisotropik melingkar / bubut halus (map + roughnessMap + bumpMap)
    for (let y = 0; y < S; y++) {
      const n = rand();
      const wave = 0.5 + 0.5 * Math.sin((y / S) * Math.PI * 16 + n * 1.4);
      const shade = Math.round(206 + n * 28 + wave * 12);
      gMap.fillStyle = `rgb(${shade - 4}, ${shade}, ${Math.min(255, shade + 6)})`;
      gMap.fillRect(0, y, S, 1);

      const rVal = Math.round(26 + n * 44 + (1 - wave) * 14);
      gRough.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      gRough.fillRect(0, y, S, 1);

      const bVal = Math.round(104 + n * 44 + (wave - 0.5) * 28);
      gBump.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      gBump.fillRect(0, y, S, 1);
    }

    // Pita kilau mesin halus (anisotropic highlight streaks)
    for (let i = 0; i < 16; i++) {
      const y = rand() * S;
      const h = 1.0 + rand() * 2.2;
      const bright = rand() > 0.45;
      gMap.fillStyle = bright ? 'rgba(255, 255, 255, 0.18)' : 'rgba(71, 85, 105, 0.14)';
      gMap.fillRect(0, y, S, h);
      gRough.fillStyle = bright ? 'rgba(20, 20, 20, 0.35)' : 'rgba(96, 96, 96, 0.32)';
      gRough.fillRect(0, y, S, h);
    }

    base = { cMap, cRough, cBump };
    BASE_CANVAS_CACHE.brushed = base;
  }

  const result = {
    map: configureTexture(base.cMap, { isColor: true, repeat: [repeatX, repeatY] }),
    roughnessMap: configureTexture(base.cRough, { isColor: false, repeat: [repeatX, repeatY] }),
    bumpMap: configureTexture(base.cBump, { isColor: false, repeat: [repeatX, repeatY] }),
  };
  CACHE[key] = result;
  return result;
}

/**
 * 4. Baja Struktural & Casing Mesin (Brushed / Painted Dark Industrial Steel, 128×128)
 * Variasi noise halus + goresan mikro tipis di map, roughnessMap, & bumpMap untuk
 * Mill Housing, Gearbox, Furnace Frame, & Gantry Crane agar pantulan rim light tidak rata plastik.
 */
export function getCastIronTextures(repeatX = 2, repeatY = 2) {
  const key = `castiron_${repeatX}_${repeatY}`;
  if (CACHE[key]) return CACHE[key];

  let base = BASE_CANVAS_CACHE.castIron;
  if (!base) {
    const S = 128;
    const rand = mulberry32(404504);
    const [cMap, gMap] = makeCanvas(S, S);
    const [cRough, gRough] = makeCanvas(S, S);
    const [cBump, gBump] = makeCanvas(S, S);

    gMap.fillStyle = '#E6EBF1';
    gMap.fillRect(0, 0, S, S);
    gRough.fillStyle = '#7A7A7A';
    gRough.fillRect(0, 0, S, S);
    gBump.fillStyle = '#808080';
    gBump.fillRect(0, 0, S, S);

    // Arah serat rol/brushing halus baja struktural
    for (let y = 0; y < S; y++) {
      const n = rand();
      const shade = Math.round(224 + (n - 0.5) * 16);
      gMap.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + 5}, 0.42)`;
      gMap.fillRect(0, y, S, 1);

      const rv = Math.round(104 + n * 38);
      gRough.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
      gRough.fillRect(0, y, S, 1);

      const bv = Math.round(118 + n * 20);
      gBump.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      gBump.fillRect(0, y, S, 1);
    }

    // Mikro-grain baja cor
    for (let i = 0; i < 520; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const dark = rand() > 0.5;
      gMap.fillStyle = dark ? 'rgba(51, 65, 85, 0.08)' : 'rgba(255, 255, 255, 0.07)';
      gMap.fillRect(x, y, 1.3, 1.3);
      gBump.fillStyle = dark ? 'rgba(96, 96, 96, 0.35)' : 'rgba(162, 162, 162, 0.30)';
      gBump.fillRect(x, y, 1.2, 1.2);
    }

    // Goresan mikro industri tipis (breaking up specular reflection)
    gMap.lineWidth = 0.7;
    gRough.lineWidth = 0.8;
    gBump.lineWidth = 0.7;
    for (let i = 0; i < 28; i++) {
      const x0 = rand() * S;
      const y0 = rand() * S;
      const len = 8 + rand() * 24;
      const ang = (rand() - 0.5) * 0.45;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;

      gMap.strokeStyle = rand() > 0.4 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(30, 41, 59, 0.12)';
      gMap.beginPath();
      gMap.moveTo(x0, y0);
      gMap.lineTo(x1, y1);
      gMap.stroke();

      gRough.strokeStyle = 'rgba(72, 72, 72, 0.45)';
      gRough.beginPath();
      gRough.moveTo(x0, y0);
      gRough.lineTo(x1, y1);
      gRough.stroke();

      gBump.strokeStyle = 'rgba(92, 92, 92, 0.48)';
      gBump.beginPath();
      gBump.moveTo(x0, y0);
      gBump.lineTo(x1, y1);
      gBump.stroke();
    }

    base = { cMap, cRough, cBump };
    BASE_CANVAS_CACHE.castIron = base;
  }

  const result = {
    map: configureTexture(base.cMap, { isColor: true, repeat: [repeatX, repeatY] }),
    roughnessMap: configureTexture(base.cRough, { isColor: false, repeat: [repeatX, repeatY] }),
    bumpMap: configureTexture(base.cBump, { isColor: false, repeat: [repeatX, repeatY] }),
  };
  CACHE[key] = result;
  return result;
}

/**
 * 5. Cladding Panel Baja Furnace / Descaler / Cooling Tower (256×256 single-bake)
 * Lengkap dengan map, roughnessMap, dan bumpMap (nat sambungan panel + kepala paku keling).
 */
export function getFurnaceCladdingTextures(repeatX = 3, repeatY = 1) {
  const key = `cladding_${repeatX}_${repeatY}`;
  if (CACHE[key]) return CACHE[key];

  let base = BASE_CANVAS_CACHE.cladding;
  if (!base) {
    const S = 256;
    const rand = mulberry32(504505);
    const [cMap, gMap] = makeCanvas(S, S);
    const [cRough, gRough] = makeCanvas(S, S);
    const [cBump, gBump] = makeCanvas(S, S);

    gMap.fillStyle = '#E6ECF3';
    gMap.fillRect(0, 0, S, S);
    gRough.fillStyle = '#E6E6E6';
    gRough.fillRect(0, 0, S, S);
    gBump.fillStyle = '#848484';
    gBump.fillRect(0, 0, S, S);

    const panels = 8;
    const pw = S / panels;
    for (let p = 0; p < panels; p++) {
      const shade = Math.round(208 + (rand() - 0.5) * 16);
      gMap.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 7})`;
      gMap.fillRect(p * pw, 0, pw, S);

      const pr = Math.round(228 + (rand() - 0.5) * 16);
      gRough.fillStyle = `rgb(${pr}, ${pr}, ${pr})`;
      gRough.fillRect(p * pw, 0, pw, S);

      // Nat vertikal antar-panel cladding
      gMap.fillStyle = 'rgba(30, 41, 59, 0.42)';
      gMap.fillRect(p * pw, 0, 1.5, S);
      gMap.fillStyle = 'rgba(255, 255, 255, 0.24)';
      gMap.fillRect(p * pw + 1.5, 0, 1.0, S);

      gBump.fillStyle = 'rgba(34, 34, 34, 0.85)';
      gBump.fillRect(p * pw, 0, 1.8, S);
      gBump.fillStyle = 'rgba(176, 176, 176, 0.45)';
      gBump.fillRect(p * pw + 1.8, 0, 1.0, S);

      // Paku keling / baut tepi panel
      for (const ry of [14, S - 14]) {
        for (const rx of [p * pw + 5, (p + 1) * pw - 5]) {
          gMap.fillStyle = 'rgba(51, 65, 85, 0.44)';
          gMap.beginPath();
          gMap.arc(rx, ry, 1.3, 0, Math.PI * 2);
          gMap.fill();

          gBump.fillStyle = 'rgba(215, 215, 215, 0.85)';
          gBump.beginPath();
          gBump.arc(rx, ry, 1.4, 0, Math.PI * 2);
          gBump.fill();
        }
      }
    }

    // Garis sambungan horizontal tengah
    gMap.fillStyle = 'rgba(30, 41, 59, 0.26)';
    gMap.fillRect(0, S / 2, S, 1.4);
    gBump.fillStyle = 'rgba(42, 42, 42, 0.72)';
    gBump.fillRect(0, S / 2, S, 1.6);

    // Grain cat & micro-wear
    for (let i = 0; i < 520; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const dark = rand() > 0.5;
      gMap.fillStyle = dark ? 'rgba(51, 65, 85, 0.10)' : 'rgba(248, 250, 252, 0.10)';
      gMap.fillRect(x, y, 1.2, 1.2);
      gRough.fillStyle = dark ? 'rgba(242, 242, 242, 0.24)' : 'rgba(212, 212, 212, 0.22)';
      gRough.fillRect(x, y, 1.2, 1.2);
      gBump.fillStyle = dark ? 'rgba(112, 112, 112, 0.25)' : 'rgba(148, 148, 148, 0.25)';
      gBump.fillRect(x, y, 1.2, 1.2);
    }

    base = { cMap, cRough, cBump };
    BASE_CANVAS_CACHE.cladding = base;
  }

  const result = {
    map: configureTexture(base.cMap, { isColor: true, repeat: [repeatX, repeatY] }),
    roughnessMap: configureTexture(base.cRough, { isColor: false, repeat: [repeatX, repeatY] }),
    bumpMap: configureTexture(base.cBump, { isColor: false, repeat: [repeatX, repeatY] }),
  };
  CACHE[key] = result;
  return result;
}

/**
 * 6. Cat Logam Industri Powder-Coat Semi-Matte (128×128 single-bake)
 * Menambahkan roughnessMap & micro-bump powder-coat tipis agar casing motor, crane, & tangki tidak polos.
 */
export function getIndustrialPaintTextures(repeatX = 2, repeatY = 2) {
  const key = `paint_${repeatX}_${repeatY}`;
  if (CACHE[key]) return CACHE[key];

  let base = BASE_CANVAS_CACHE.paint;
  if (!base) {
    const S = 128;
    const rand = mulberry32(604506);
    const [cRough, gRough] = makeCanvas(S, S);
    const [cBump, gBump] = makeCanvas(S, S);

    gRough.fillStyle = '#848484';
    gRough.fillRect(0, 0, S, S);
    gBump.fillStyle = '#808080';
    gBump.fillRect(0, 0, S, S);

    for (let i = 0; i < 420; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const dark = rand() > 0.5;
      gRough.fillStyle = dark ? 'rgba(152, 152, 152, 0.22)' : 'rgba(108, 108, 108, 0.20)';
      gRough.fillRect(x, y, 1.3, 1.3);
      gBump.fillStyle = dark ? 'rgba(108, 108, 108, 0.30)' : 'rgba(148, 148, 148, 0.28)';
      gBump.fillRect(x, y, 1.3, 1.3);
    }

    // Sedikit goresan halus pada lapisan cat mesin
    gRough.lineWidth = 0.7;
    for (let i = 0; i < 16; i++) {
      const x0 = rand() * S;
      const y0 = rand() * S;
      const len = 6 + rand() * 18;
      const ang = rand() * Math.PI * 2;
      gRough.strokeStyle = 'rgba(84, 84, 84, 0.36)';
      gRough.beginPath();
      gRough.moveTo(x0, y0);
      gRough.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
      gRough.stroke();
    }

    base = { cRough, cBump };
    BASE_CANVAS_CACHE.paint = base;
  }

  const result = {
    roughnessMap: configureTexture(base.cRough, { isColor: false, repeat: [repeatX, repeatY] }),
    bumpMap: configureTexture(base.cBump, { isColor: false, repeat: [repeatX, repeatY] }),
  };
  CACHE[key] = result;
  return result;
}

/**
 * 7. Bata Tahan Api (Refractory Firebrick) untuk Dinding Dalam Furnace Z2 saat Cutaway (256×256)
 * Pola susunan bata selang-seling (running bond) lengkap dengan nat mortar, variasi warna alumina-clay,
 * roughness matte keramik, dan relief bumpMap.
 */
export function getRefractoryBrickTextures(repeatX = 4, repeatY = 2) {
  const key = `refractory_${repeatX}_${repeatY}`;
  if (CACHE[key]) return CACHE[key];

  let base = BASE_CANVAS_CACHE.refractory;
  if (!base) {
    const S = 256;
    const rand = mulberry32(704507);
    const [cMap, gMap] = makeCanvas(S, S);
    const [cRough, gRough] = makeCanvas(S, S);
    const [cBump, gBump] = makeCanvas(S, S);

    // Dasar nat mortar tahan api gelap
    gMap.fillStyle = '#3B2C26';
    gMap.fillRect(0, 0, S, S);
    gRough.fillStyle = '#F2F2F2';
    gRough.fillRect(0, 0, S, S);
    gBump.fillStyle = '#3A3A3A';
    gBump.fillRect(0, 0, S, S);

    const rows = 8;
    const cols = 4;
    const brickH = S / rows;
    const brickW = S / cols;
    const mortar = 2.4;

    for (let r = 0; r < rows; r++) {
      const offsetX = (r % 2) * (brickW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * brickW + offsetX + mortar * 0.5;
        const by = r * brickH + mortar * 0.5;
        const bw = brickW - mortar;
        const bh = brickH - mortar;

        // Variasi tonal hangat bata refraktori alumina-silika + sedikit jelaga pembakaran
        const tone = rand();
        const cr = Math.round(138 + tone * 34);
        const cg = Math.round(92 + tone * 26);
        const cb = Math.round(68 + tone * 18);
        gMap.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
        gMap.fillRect(bx, by, bw, bh);

        // Sedikit gradasi hangat di tepi bata
        gMap.strokeStyle = 'rgba(42, 24, 16, 0.28)';
        gMap.lineWidth = 1.1;
        gMap.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

        const rv = Math.round(212 + rand() * 32);
        gRough.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
        gRough.fillRect(bx, by, bw, bh);

        const bv = Math.round(154 + rand() * 36);
        gBump.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
        gBump.fillRect(bx, by, bw, bh);
      }
    }

    // Tekstur pori keramik & jelaga panas pada permukaan bata
    for (let i = 0; i < 720; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const sz = 1 + rand() * 1.6;
      const dark = rand() > 0.42;
      gMap.fillStyle = dark ? 'rgba(36, 18, 12, 0.20)' : 'rgba(215, 168, 128, 0.12)';
      gMap.fillRect(x, y, sz, sz);
      gBump.fillStyle = dark ? 'rgba(90, 90, 90, 0.34)' : 'rgba(204, 204, 204, 0.26)';
      gBump.fillRect(x, y, sz, sz);
    }

    base = { cMap, cRough, cBump };
    BASE_CANVAS_CACHE.refractory = base;
  }

  const result = {
    map: configureTexture(base.cMap, { isColor: true, repeat: [repeatX, repeatY] }),
    roughnessMap: configureTexture(base.cRough, { isColor: false, repeat: [repeatX, repeatY] }),
    bumpMap: configureTexture(base.cBump, { isColor: false, repeat: [repeatX, repeatY] }),
  };
  CACHE[key] = result;
  return result;
}

/**
 * 8. Kerak Mill Scale di atas Bara Oranye Billet Panas (emissiveMap + bumpMap, 128×128)
 * Menghasilkan bercak kerak oksida besi gelap terpecah-pecah di atas urat bara pijar (#F97316 / #FF5A1F)
 * untuk billet panas Z2 (Cutaway Hearth) & batang mendingin Z5 (Cooling Bed).
 */
export function getHotMillScaleTextures(repeatX = 2, repeatY = 1) {
  const key = `millscale_${repeatX}_${repeatY}`;
  if (CACHE[key]) return CACHE[key];

  let base = BASE_CANVAS_CACHE.millScale;
  if (!base) {
    const S = 128;
    const rand = mulberry32(804508);
    const [cEmis, gEmis] = makeCanvas(S, S);
    const [cBump, gBump] = makeCanvas(S, S);

    // Dasar bara oranye pijar menyala terang
    gEmis.fillStyle = '#FF9C3B';
    gEmis.fillRect(0, 0, S, S);
    gBump.fillStyle = '#6A6A6A';
    gBump.fillRect(0, 0, S, S);

    // Variasi intensitas panas bara
    for (let i = 0; i < 24; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const r = 10 + rand() * 24;
      const hot = rand() > 0.45;
      const grd = gEmis.createRadialGradient(x, y, 1, x, y, r);
      grd.addColorStop(0, hot ? 'rgba(255, 224, 130, 0.75)' : 'rgba(249, 115, 22, 0.65)');
      grd.addColorStop(1, 'rgba(255, 90, 31, 0)');
      gEmis.fillStyle = grd;
      gEmis.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Serpihan kerak oksida gelap (mill scale flakes) memanjang searah pengerolan
    for (let i = 0; i < 85; i++) {
      const cx = rand() * S;
      const cy = rand() * S;
      const rx = 4 + rand() * 14;
      const ry = 1.6 + rand() * 4.5;
      const alpha = 0.42 + rand() * 0.42;

      // Gambar pada posisi wrap-around agar seamless horizontal/vertikal
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          const px = cx + ox;
          const py = cy + oy;
          if (px + rx < 0 || px - rx > S || py + ry < 0 || py - ry > S) continue;

          gEmis.fillStyle = `rgba(38, 12, 4, ${alpha})`;
          gEmis.beginPath();
          gEmis.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
          gEmis.fill();

          const bv = Math.round(168 + rand() * 56);
          gBump.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.72)`;
          gBump.beginPath();
          gBump.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
          gBump.fill();
        }
      }
    }

    // Retakan tipis bara menyala menembus kerak scale
    gEmis.lineWidth = 1.1;
    gBump.lineWidth = 1.0;
    for (let i = 0; i < 22; i++) {
      const x0 = rand() * S;
      const y0 = rand() * S;
      const len = 10 + rand() * 28;
      const ang = (rand() - 0.5) * 0.35;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;

      gEmis.strokeStyle = 'rgba(255, 232, 160, 0.72)';
      gEmis.beginPath();
      gEmis.moveTo(x0, y0);
      gEmis.lineTo(x1, y1);
      gEmis.stroke();

      gBump.strokeStyle = 'rgba(48, 48, 48, 0.75)';
      gBump.beginPath();
      gBump.moveTo(x0, y0);
      gBump.lineTo(x1, y1);
      gBump.stroke();
    }

    base = { cEmis, cBump };
    BASE_CANVAS_CACHE.millScale = base;
  }

  const result = {
    emissiveMap: configureTexture(base.cEmis, { isColor: true, repeat: [repeatX, repeatY] }),
    bumpMap: configureTexture(base.cBump, { isColor: false, repeat: [repeatX, repeatY] }),
  };
  CACHE[key] = result;
  return result;
}

/**
 * 9. Tekstur Decal Contact Ambient Occlusion (Rect-Soft 64×64 & Radial-Soft 64×64)
 * Gradien lunak 64×64 disaring bilinear GPU -> penapakan mesin berat yang ramah FPS.
 */
export function getContactAoRectTexture() {
  if (CACHE.aoRect) return CACHE.aoRect;

  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const data = img.data;
  const margin = 0.28;

  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < S; y++) {
    const ny = Math.abs((y / (S - 1)) * 2 - 1);
    const fy = 1 - smoothstep(1 - margin * 2, 1, ny);
    for (let x = 0; x < S; x++) {
      const nx = Math.abs((x / (S - 1)) * 2 - 1);
      const fx = 1 - smoothstep(1 - margin * 2, 1, nx);
      const a = Math.pow(fx * fy, 1.35);
      const idx = (y * S + x) * 4;
      data[idx] = 2;
      data[idx + 1] = 4;
      data[idx + 2] = 10;
      data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = configureTexture(c, { isColor: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: 1 });
  CACHE.aoRect = tex;
  return tex;
}

export function getContactAoRadialTexture() {
  if (CACHE.aoRadial) return CACHE.aoRadial;

  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  const grd = ctx.createRadialGradient(S / 2, S / 2, S * 0.08, S / 2, S / 2, S * 0.5);
  grd.addColorStop(0, 'rgba(2, 4, 10, 0.96)');
  grd.addColorStop(0.52, 'rgba(2, 4, 10, 0.48)');
  grd.addColorStop(0.82, 'rgba(2, 4, 10, 0.12)');
  grd.addColorStop(1, 'rgba(2, 4, 10, 0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, S, S);

  const tex = configureTexture(c, { isColor: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: 1 });
  CACHE.aoRadial = tex;
  return tex;
}
