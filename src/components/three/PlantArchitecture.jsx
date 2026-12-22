import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Box, Instanced } from './shared/primitives';
import { C, PLINTH_Y } from './shared/layout';
import { getFurnaceCladdingTextures } from './shared/proceduralTextures';

/**
 * Arsitektur Gedung Pabrik Utama HRM-STEEL (Dark Industrial Slate).
 * - Rangka portal baja dark slate sepanjang X = -35 s.d. +28.5 (Z = -6.3 s.d. +6.7).
 * - Atap & dinding belakang matte dark industrial slate (#242D3B–#333F50, roughness 0.85–0.90, envMapIntensity 0.18–0.22).
 * - 5 kolom baja foreground di depan Z2–Z4 (X = -25.5, -13.5, -7, 1, 9) otomatis disembunyikan saat kamera
 *   di-zoom dekat ke Z2–Z4 agar tidak menghalangi pandangan mesin, namun tetap tampil utuh di mode ALL Overview.
 */

const FRAME_XS = [-35, -25.5, -13.5, -7, 1, 9, 18.5, 28.5];
const Z24_FG_COL_SET = new Set([-25.5, -13.5, -7, 1, 9]);
const X0 = FRAME_XS[0];
const X1 = FRAME_XS[FRAME_XS.length - 1];
const CX = (X0 + X1) / 2;
const HALL_LEN = X1 - X0;
const Z_BACK = -6.3;
const Z_FRONT = 6.7;
const Z_MID = (Z_BACK + Z_FRONT) / 2;
const HALL_DEPTH = Z_FRONT - Z_BACK; // 13.0
const H_EAVE = 8.2;

/** Tekstur papan nama "HRM" prosedural (Canvas 2D, tanpa aset eksternal). */
function useHrmSignTexture() {
  const gl = useThree((s) => s.gl);
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 960;
    c.height = 220;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, c.width, c.height);
    // Border tipis industrial
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
    // Garis aksen oranye panas di sisi kiri & bawah (#F97316)
    ctx.fillStyle = '#F97316';
    ctx.fillRect(28, 36, 18, 126);
    ctx.fillRect(28, 182, c.width - 56, 12);
    // Wordmark tegas "HRM-STEEL"
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 112px "Segoe UI", Arial, Helvetica, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('HRM', 72, 102);
    const w1 = ctx.measureText('HRM').width;
    ctx.fillStyle = '#F97316';
    ctx.fillText('-', 72 + w1 + 4, 102);
    const w2 = ctx.measureText('-').width;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText('STEEL', 72 + w1 + 8 + w2, 102);
    // Subteks tipis kanan (cyan utilitas)
    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 24px "Segoe UI", Arial, Helvetica, sans-serif';
    ctx.fillText('300K TPA', 780, 104);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy?.() ?? 4);
    return t;
  }, [gl]);

  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function PlantArchitecture({ hideZ24Foreground = false }) {
  const hrmSign = useHrmSignTexture();
  const hallCladTex = useMemo(() => getFurnaceCladdingTextures(10, 1), []);
  const z24FgGroupRef = useRef(null);
  const hideZ24Ref = useRef(hideZ24Foreground);
  hideZ24Ref.current = hideZ24Foreground;

  // Sembunyikan otomatis 5 tiang kolom baja foreground Z2–Z4 saat preset/zoom dekat ke Z2–Z4; tetap utuh di ALL Overview
  useFrame(({ camera }) => {
    const g = z24FgGroupRef.current;
    if (!g) return;
    const zoomedIntoZ24 =
      camera.position.z < 27 && camera.position.x > -28 && camera.position.x < 17;
    const nextVisible = !(hideZ24Ref.current || zoomedIntoZ24);
    if (g.visible !== nextVisible) g.visible = nextVisible;
  });

  const { columns, colBases, z24FgCols, z24FgBases } = useMemo(() => {
    const out = [];
    const bases = [];
    const fgCols = [];
    const fgBases = [];
    const colH = H_EAVE - PLINTH_Y;
    for (const x of FRAME_XS) {
      out.push({ position: [x, PLINTH_Y + colH / 2, Z_BACK] });
      bases.push({ position: [x, PLINTH_Y + 0.06, Z_BACK] });
      if (Z24_FG_COL_SET.has(x)) {
        fgCols.push({ position: [x, PLINTH_Y + colH / 2, Z_FRONT] });
        fgBases.push({ position: [x, PLINTH_Y + 0.06, Z_FRONT] });
      } else {
        out.push({ position: [x, PLINTH_Y + colH / 2, Z_FRONT] });
        bases.push({ position: [x, PLINTH_Y + 0.06, Z_FRONT] });
      }
    }
    return { columns: out, colBases: bases, z24FgCols: fgCols, z24FgBases: fgBases };
  }, []);

  const rafters = useMemo(
    () => FRAME_XS.map((x) => ({ position: [x, H_EAVE, Z_MID] })),
    [],
  );

  // Purlin atap tipis (hanya setengah bagian belakang agar bagian depan cutaway terbuka)
  const purlins = useMemo(() => {
    const out = [];
    for (const z of [-5.2, -3.2, -1.2]) {
      out.push({ position: [CX, H_EAVE + 0.16, z] });
    }
    return out;
  }, []);

  return (
    <group userData={{ thermalAmbient: true }}>
      {/* Kolom portal baja struktural belakang & tepi (dark industrial slate matte) */}
      <Instanced items={columns} castShadow>
        <boxGeometry args={[0.32, H_EAVE - PLINTH_Y, 0.36]} />
        <meshStandardMaterial color="#333F50" metalness={0.18} roughness={0.86} envMapIntensity={0.22} />
      </Instanced>
      <Instanced items={colBases} castShadow={false}>
        <boxGeometry args={[0.54, 0.12, 0.58]} />
        <meshStandardMaterial color="#1E2734" metalness={0.2} roughness={0.86} envMapIntensity={0.2} />
      </Instanced>

      {/* 5 Kolom baja foreground depan Z2–Z4 (auto-hide saat zoom dekat Z2–Z4, tampil rapi di ALL Overview) */}
      <group ref={z24FgGroupRef} userData={{ noBatch: true }}>
        <Instanced items={z24FgCols} castShadow={false}>
          <boxGeometry args={[0.32, H_EAVE - PLINTH_Y, 0.36]} />
          <meshStandardMaterial color="#333F50" metalness={0.18} roughness={0.86} envMapIntensity={0.22} />
        </Instanced>
        <Instanced items={z24FgBases} castShadow={false}>
          <boxGeometry args={[0.54, 0.12, 0.58]} />
          <meshStandardMaterial color="#1E2734" metalness={0.2} roughness={0.86} envMapIntensity={0.2} />
        </Instanced>
      </group>

      {/* Balok melintang (rafter) baja struktural di tiap portal */}
      <Instanced items={rafters} castShadow={false}>
        <boxGeometry args={[0.24, 0.32, HALL_DEPTH + 0.4]} />
        <meshStandardMaterial color="#333F50" metalness={0.18} roughness={0.86} envMapIntensity={0.22} />
      </Instanced>

      {/* Balok longitudinal atas (depan & belakang) dengan lis oranye tegas */}
      <Box size={[HALL_LEN + 0.4, 0.52, 0.28]} position={[CX, H_EAVE + 0.12, Z_FRONT]} color="#26303E" metalness={0.16} roughness={0.88} envMapIntensity={0.2} castShadow={false} />
      <Box size={[HALL_LEN + 0.4, 0.11, 0.32]} position={[CX, H_EAVE - 0.18, Z_FRONT]} color={C.orange} metalness={0.2} roughness={0.48} castShadow={false} />
      <Box size={[HALL_LEN + 0.4, 0.48, 0.28]} position={[CX, H_EAVE + 0.1, Z_BACK]} color="#2B3544" metalness={0.16} roughness={0.88} envMapIntensity={0.2} castShadow={false} />

      {/* Purlin & atap cutaway setengah belakang (dark industrial slate matte) */}
      <Instanced items={purlins} castShadow={false}>
        <boxGeometry args={[HALL_LEN, 0.11, 0.13]} />
        <meshStandardMaterial color="#2D3748" metalness={0.18} roughness={0.88} envMapIntensity={0.2} />
      </Instanced>

      {/* Panel atap utama pabrik (dark industrial slate #242D3B matte, bebas wash-out) */}
      <Box
        size={[HALL_LEN, 0.08, 4.4]}
        position={[CX, H_EAVE + 0.26, Z_BACK + 2.2]}
        color="#242D3B"
        metalness={0.14}
        roughness={0.9}
        envMapIntensity={0.18}
        map={hallCladTex.map}
        roughnessMap={hallCladTex.roughnessMap}
        castShadow={false}
      />

      {/* Kaca atap cutaway presisi (opacity tipis + rendah spekular agar bebas silau putih-biru di atas lini) */}
      <mesh position={[CX, H_EAVE + 0.24, Z_BACK + 6.6]} castShadow={false} receiveShadow={false}>
        <boxGeometry args={[HALL_LEN - 0.4, 0.03, 4.2]} />
        <meshStandardMaterial
          color="#BAE6FD"
          transparent
          opacity={0.07}
          roughness={0.52}
          metalness={0.05}
          envMapIntensity={0.22}
          depthWrite={false}
        />
      </mesh>
      {/* Bingkai tepi kaca atap agar siluet arsitektur terbaca tajam */}
      <Box size={[HALL_LEN - 0.4, 0.05, 0.08]} position={[CX, H_EAVE + 0.24, Z_BACK + 8.7]} color="#333F50" metalness={0.18} roughness={0.86} envMapIntensity={0.22} castShadow={false} />

      {/* Cladding dinding belakang bagian atas (dark industrial slate #2A3443 matte) */}
      <Box
        size={[HALL_LEN, 3.6, 0.16]}
        position={[CX, 6.2, Z_BACK - 0.12]}
        color="#2A3443"
        metalness={0.14}
        roughness={0.89}
        envMapIntensity={0.19}
        map={hallCladTex.map}
        roughnessMap={hallCladTex.roughnessMap}
        bumpMap={hallCladTex.bumpMap}
        bumpScale={0.01}
        castShadow
      />
      <Box
        size={[HALL_LEN, 0.12, 0.2]}
        position={[CX, 4.44, Z_BACK - 0.12]}
        color="#242D3B"
        metalness={0.16}
        roughness={0.88}
        envMapIntensity={0.2}
        castShadow={false}
      />

      {/* Dinding kaca cutaway depan (hanya pita tipis atas, bebas silau spekular) */}
      <mesh position={[CX, 7.25, Z_FRONT + 0.06]} castShadow={false} receiveShadow={false}>
        <boxGeometry args={[HALL_LEN - 0.4, 1.3, 0.04]} />
        <meshStandardMaterial
          color="#BAE6FD"
          transparent
          opacity={0.07}
          roughness={0.52}
          metalness={0.05}
          envMapIntensity={0.22}
          depthWrite={false}
        />
      </mesh>
      <Box size={[HALL_LEN - 0.4, 0.06, 0.08]} position={[CX, 6.6, Z_FRONT + 0.06]} color="#333F50" metalness={0.18} roughness={0.86} envMapIntensity={0.22} castShadow={false} />
      {/* Dinding ujung barat (X = -35, dark industrial slate matte) dengan potongan kaca cutaway jernih */}
      <Box size={[0.16, 3.2, HALL_DEPTH]} position={[X0 - 0.12, 6.6, Z_MID]} color="#2A3443" metalness={0.14} roughness={0.89} envMapIntensity={0.19} castShadow={false} />
      <mesh position={[X0 - 0.12, 3.2, Z_MID]} castShadow={false} receiveShadow={false}>
        <boxGeometry args={[0.04, 3.6, HALL_DEPTH - 0.8]} />
        <meshStandardMaterial
          color="#BAE6FD"
          transparent
          opacity={0.06}
          roughness={0.52}
          metalness={0.05}
          envMapIntensity={0.22}
          depthWrite={false}
        />
      </mesh>

      {/* Papan nama tegas "HRM-STEEL" di atas fascia gedung utama — tepat di tengah bay [-7..+1] agar bebas clipping tiang & balok */}
      <group position={[-3.0, H_EAVE + 1.36, Z_FRONT + 0.12]}>
        {/* 2 tiang dudukan baja menopang papan rapi di atas fascia beam */}
        <Box size={[0.14, 0.36, 0.14]} position={[-2.2, -1.06, -0.08]} color={C.slate700} metalness={0.62} roughness={0.42} castShadow={false} />
        <Box size={[0.14, 0.36, 0.14]} position={[2.2, -1.06, -0.08]} color={C.slate700} metalness={0.62} roughness={0.42} castShadow={false} />
        <Box size={[6.6, 1.88, 0.2]} position={[0, 0, -0.05]} color="#1E293B" metalness={0.35} roughness={0.5} castShadow={false} />
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[6.36, 1.76]} />
          <meshLambertMaterial map={hrmSign} />
        </mesh>
      </group>

      {/* Papan nama "HRM" di fasad samping barat gedung utama */}
      <group position={[X0 - 0.24, 6.8, Z_MID]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <planeGeometry args={[6.4, 1.74]} />
          <meshLambertMaterial map={hrmSign} />
        </mesh>
      </group>
    </group>
  );
}

export default memo(PlantArchitecture);
