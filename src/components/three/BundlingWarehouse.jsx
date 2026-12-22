import { memo, useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BeveledSlab, Box, Cyl, Instanced } from './shared/primitives';
import { C, PLINTH_Y } from './shared/layout';
import { getFurnaceCladdingTextures } from './shared/proceduralTextures';

/**
 * Zona 5 / Z6 — Bundling BD-303 & Gudang Produk Jadi HRM-STEEL (X +24 s.d. +36, Z −6.15 s.d. +6.45)
 * - Produk akhir sesuai 02-engineering-specs.md: bundel batang bulat Ø 16 mm × 12 m (±2 ton, 4 ikatan kawat).
 * - Rak cradle penyangga baja berprofil U-pocket dengan tiang penahan & gusset (InstancedMesh)
 *   berpijak tepat di PLINTH_Y = 0.22 (luar gudang) & lantai gudang (dalam gudang saat cutaway).
 * - Mesin bundling BD-303 berpijak di atas plinth beton ber-bevel.
 * - Overhead gantry crane ujung lini (CR-304) dikelola di OverheadCranes.jsx.
 */

function useWarehouseBrandTexture() {
  const gl = useThree((s) => s.gl);
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 220;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#161E2B';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
    // Ikon dua balok baja
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(38, 46, 112, 36);
    ctx.fillStyle = '#F97316';
    ctx.fillRect(38, 104, 112, 48);
    // Wordmark tegas HRM-STEEL
    ctx.fillStyle = '#F1F5F9';
    ctx.font = '900 116px "Segoe UI", Arial, Helvetica, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('HRM', 184, 98);
    const w = ctx.measureText('HRM').width;
    ctx.fillStyle = '#F97316';
    ctx.fillText('-', 184 + w + 4, 98);
    const w2 = ctx.measureText('-').width;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillText('STEEL', 184 + w + 8 + w2, 98);
    // Garis aksen oranye bawah (#F97316)
    ctx.fillStyle = '#F97316';
    ctx.fillRect(38, 182, c.width - 76, 10);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy?.() ?? 4);
    return t;
  }, [gl]);

  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

const WH = { x0: 28.5, x1: 36, z0: -6, z1: 6, h: 6.2 };
const WCX = (WH.x0 + WH.x1) / 2;
const WW = WH.x1 - WH.x0;
const WD = WH.z1 - WH.z0;
const WH_FLOOR_Y = PLINTH_Y + 0.22; // 0.44

/**
 * Rak Cradle baja penyangga bundel batang Ø16 mm (4 ikatan pita #D94E1F per bundel).
 * baseY = elevasi permukaan tumpuan (PLINTH_Y di yard luar, WH_FLOOR_Y di dalam gudang).
 */
function BundleCradleRack({ origin, baseY = PLINTH_Y }) {
  const { items, straps, uprights, gussets, crossRails } = useMemo(() => {
    const out = [];
    const bandOut = [];
    const postOut = [];
    const gussetOut = [];
    const railOut = [];

    const r = 0.26;
    const skidH = 0.16;
    const rows = [4, 3, 2];

    // 3 rangka cradle melintang (barat, tengah, timur)
    for (const dx of [-1.1, 0, 1.1]) {
      railOut.push({ position: [origin[0] + dx, baseY + skidH / 2, origin[2]] });
      // Tiang pocket penahan samping kiri-kanan cradle + gusset kaki penguat
      postOut.push({ position: [origin[0] + dx, baseY + 0.72, origin[2] - 1.28] });
      postOut.push({ position: [origin[0] + dx, baseY + 0.72, origin[2] + 1.28] });
      gussetOut.push({ position: [origin[0] + dx, baseY + 0.22, origin[2] - 1.17] });
      gussetOut.push({ position: [origin[0] + dx, baseY + 0.22, origin[2] + 1.17] });
    }

    rows.forEach((n, layer) => {
      for (let i = 0; i < n; i++) {
        const y = baseY + skidH + r + layer * r * 1.72;
        const z = origin[2] + (i - (n - 1) / 2) * r * 2.06;
        out.push({
          position: [origin[0], y, z],
          rotation: [0, 0, Math.PI / 2],
        });
        // 4 titik ikatan kawat pengikat oranye (#D94E1F) sesuai 02-engineering-specs.md
        for (const bx of [-1.12, -0.38, 0.38, 1.12]) {
          bandOut.push({ position: [origin[0] + bx, y, z], rotation: [0, 0, Math.PI / 2] });
        }
      }
    });

    return { items: out, straps: bandOut, uprights: postOut, gussets: gussetOut, crossRails: railOut };
  }, [origin, baseY]);

  return (
    <group>
      {/* Balok dasar cradle baja */}
      <Instanced items={crossRails} castShadow={false}>
        <boxGeometry args={[0.2, 0.16, 2.74]} />
        <meshStandardMaterial color={C.steelCast} metalness={0.65} roughness={0.42} />
      </Instanced>
      {/* Tiang U-pocket penahan samping bundel & gusset pangkal */}
      <Instanced items={uprights} castShadow={false}>
        <boxGeometry args={[0.14, 1.44, 0.14]} />
        <meshStandardMaterial color={C.craneYellow} metalness={0.2} roughness={0.58} />
      </Instanced>
      <Instanced items={gussets} castShadow={false}>
        <boxGeometry args={[0.16, 0.28, 0.18]} />
        <meshStandardMaterial color={C.slate700} metalness={0.65} roughness={0.42} />
      </Instanced>
      {/* Bundel batang baja Ø16 mm (mill finish) */}
      <Instanced items={items} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 3.05, 12]} />
        <meshStandardMaterial color={C.billet} metalness={0.55} roughness={0.55} />
      </Instanced>
      {/* 4 pita pengikat kawat per bundel (#D94E1F) */}
      <Instanced items={straps} castShadow={false}>
        <cylinderGeometry args={[0.275, 0.275, 0.065, 12]} />
        <meshStandardMaterial color={C.orange} metalness={0.22} roughness={0.52} />
      </Instanced>
    </group>
  );
}

function BundlingWarehouse({ cutaway = false }) {
  const brand = useWarehouseBrandTexture();
  const whCladTex = useMemo(() => getFurnaceCladdingTextures(4, 2), []);

  const { wallPanels, bollards } = useMemo(() => {
    const panels = [];
    for (let z = WH.z0 + 1; z < WH.z1 - 0.5; z += 1.5) {
      panels.push({ position: [WH.x1 + 0.03, WH_FLOOR_Y + 3.0, z] });
    }
    // Bollard pengaman di sisi pintu loading dock
    const bols = [
      { position: [28.65, PLINTH_Y + 0.45, WH.z1 + 0.26] },
      { position: [32.35, PLINTH_Y + 0.45, WH.z1 + 0.26] },
    ];
    return { wallPanels: panels, bollards: bols };
  }, []);

  return (
    <group>
      {/* Mesin Automatic Bundling & Strapping BD-303 (X = 26.9, Z = 5.35) berpijak di PLINTH_Y */}
      <group position={[26.9, PLINTH_Y, 5.35]}>
        <BeveledSlab width={1.92} depth={2.42} height={0.14} bevel={0.025} yBottom={0} color={C.concrete} />
        {/* Rangka dasar & meja pengikat */}
        <Box size={[1.7, 0.24, 2.2]} position={[0, 0.26, 0]} color={C.steelCast} metalness={0.65} roughness={0.42} castShadow={false} />
        <Box size={[1.74, 0.07, 2.24]} position={[0, 0.41, 0]} color={C.water} metalness={0.2} roughness={0.56} castShadow={false} />
        {/* 2 Tiang portal rangka utama */}
        <Box size={[0.36, 2.02, 0.36]} position={[0, 1.42, 0.88]} color="#556478" metalness={0.52} roughness={0.56} envMapIntensity={0.34} />
        <Box size={[0.36, 2.02, 0.36]} position={[0, 1.42, -0.88]} color="#556478" metalness={0.52} roughness={0.56} envMapIntensity={0.34} />
        {/* Kepala portal & aktuator hidraulik */}
        <Box size={[0.68, 0.38, 2.22]} position={[0, 2.52, 0]} color={C.slate700} metalness={0.65} roughness={0.42} />
        <Cyl radius={0.19} height={0.52} position={[0, 2.94, 0]} color={C.water} metalness={0.22} roughness={0.56} castShadow={false} />
        <Cyl radius={0.13} height={0.26} position={[-0.48, 2.82, 0.5]} color={C.orange} metalness={0.18} roughness={0.58} castShadow={false} />
        {/* Cincin pengikat kawat oranye (#D94E1F) */}
        <mesh position={[0, 1.15, 0]} rotation={[0, Math.PI / 2, 0]} castShadow={false}>
          <torusGeometry args={[0.64, 0.085, 12, 32]} />
          <meshStandardMaterial color={C.orange} metalness={0.35} roughness={0.46} />
        </mesh>
        {/* Kabinet kontrol samping mesin */}
        <Box size={[0.54, 1.32, 0.42]} position={[-0.75, 0.66, -1.32]} color="#2C3747" metalness={0.22} roughness={0.8} envMapIntensity={0.22} castShadow={false} />
        <Box size={[0.56, 0.12, 0.44]} position={[-0.75, 1.16, -1.32]} color={C.water} metalness={0.2} roughness={0.7} envMapIntensity={0.25} castShadow={false} />
      </group>

      {/* 2 Rak Cradle Stok Bundel Produk Jadi di area transfer crane (menempel di PLINTH_Y) */}
      <BundleCradleRack origin={[25.9, 0, 1.0]} baseY={PLINTH_Y} />
      <BundleCradleRack origin={[25.9, 0, -2.6]} baseY={PLINTH_Y} />

      {/* Plinth dasar gedung gudang berpijak tepat pada PLINTH_Y */}
      <BeveledSlab
        width={WW + 0.36}
        depth={WD + 0.36}
        height={0.22}
        bevel={0.03}
        x={WCX}
        yBottom={PLINTH_Y}
        z={0}
        color={C.concrete}
      />

      {cutaway ? (
        <group>
          {/* Kerangka potongan transparan gudang */}
          <mesh position={[WCX, WH_FLOOR_Y + WH.h / 2, 0]} castShadow={false} receiveShadow={false}>
            <boxGeometry args={[WW, WH.h, WD]} />
            <meshStandardMaterial color="#E5E7EB" transparent opacity={0.13} depthWrite={false} roughness={0.5} />
          </mesh>
          {/* Rak stok bundel interior gudang terlihat jelas saat mode Cutaway */}
          <BundleCradleRack origin={[32.0, 0, 2.2]} baseY={WH_FLOOR_Y} />
          <BundleCradleRack origin={[32.0, 0, -2.2]} baseY={WH_FLOOR_Y} />
          <Box size={[WW, 0.08, 0.08]} position={[WCX, WH_FLOOR_Y + WH.h, WH.z1]} color={C.orange} castShadow={false} />
        </group>
      ) : (
        <group>
          <Box
            size={[WW, WH.h, WD]}
            position={[WCX, WH_FLOOR_Y + WH.h / 2, 0]}
            color="#2A3443"
            metalness={0.14}
            roughness={0.96}
            envMapIntensity={0.19}
            map={whCladTex.map}
            roughnessMap={whCladTex.roughnessMap}
            bumpMap={whCladTex.bumpMap}
            bumpScale={0.012}
            castShadow
          />
          <Box
            size={[WW + 0.42, 0.28, WD + 0.42]}
            position={[WCX, WH_FLOOR_Y + WH.h + 0.14, 0]}
            color="#242D3B"
            metalness={0.16}
            roughness={0.88}
            envMapIntensity={0.2}
            castShadow={false}
          />
          <Box
            size={[1.1, 0.2, WD - 1.4]}
            position={[WCX, WH_FLOOR_Y + WH.h + 0.36, 0]}
            color="#2C3B4E"
            metalness={0.14}
            roughness={0.85}
            envMapIntensity={0.22}
            castShadow={false}
          />

          {/* Fasad depan (Z = +6): pintu loading dock, bollard, logo HRM-STEEL, garis oranye */}
          <Box size={[3.4, 3.2, 0.06]} position={[30.5, WH_FLOOR_Y + 1.6, WH.z1 + 0.03]} color="#232C3A" metalness={0.18} roughness={0.86} envMapIntensity={0.2} castShadow={false} />
          {[0.9, 1.6, 2.3, 3.0].map((y) => (
            <Box key={y} size={[3.4, 0.035, 0.08]} position={[30.5, WH_FLOOR_Y + y - 0.3, WH.z1 + 0.05]} color="#1B2330" metalness={0.2} roughness={0.86} envMapIntensity={0.2} castShadow={false} />
          ))}
          <Box size={[1.2, 2.2, 0.05]} position={[34.5, WH_FLOOR_Y + 1.1, WH.z1 + 0.03]} color="#333F50" metalness={0.16} roughness={0.86} envMapIntensity={0.2} castShadow={false} />
          <mesh position={[WCX, WH_FLOOR_Y + 4.85, WH.z1 + 0.04]}>
            <planeGeometry args={[6.7, 1.44]} />
            <meshLambertMaterial map={brand} />
          </mesh>
          <Box size={[WW, 0.065, 0.05]} position={[WCX, WH_FLOOR_Y + 3.95, WH.z1 + 0.04]} color={C.orange} castShadow={false} />

          {/* Bollard pengaman loading dock (InstancedMesh) */}
          <Instanced items={bollards} castShadow={false}>
            <cylinderGeometry args={[0.07, 0.07, 0.9, 10]} />
            <meshStandardMaterial color={C.craneYellow} metalness={0.2} roughness={0.58} />
          </Instanced>

          {/* Fasad samping timur (X = +36): panel vertikal dark slate + logo HRM-STEEL */}
          <Instanced items={wallPanels} castShadow={false}>
            <boxGeometry args={[0.05, 3.8, 0.5]} />
            <meshStandardMaterial color="#333F50" metalness={0.16} roughness={0.87} envMapIntensity={0.2} />
          </Instanced>
          <mesh position={[WH.x1 + 0.05, WH_FLOOR_Y + 5.05, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[6.6, 1.42]} />
            <meshLambertMaterial map={brand} />
          </mesh>
        </group>
      )}
    </group>
  );
}

export default memo(BundlingWarehouse);
