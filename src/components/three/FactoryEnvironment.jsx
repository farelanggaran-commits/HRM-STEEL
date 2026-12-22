import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Box, Cyl, Instanced, Pipe } from './shared/primitives';
import { BASE_SLAB_Y, C } from './shared/layout';
import {
  getConcreteTextures,
  getFurnaceCladdingTextures,
  getIndustrialPaintTextures,
} from './shared/proceduralTextures';
import { simState } from '../../simulation/simulationStore';

/**
 * FactoryEnvironment.jsx — Gaya Arsitektur Teknis Putih Bersih (Engineering Blueprint)
 * Hanya memuat elemen utilitas inti pabrik di sisi belakang (Z = -18 s.d. -12):
 * 1. Induced-Draft Cooling Tower 2 sel (CT-402, 450 m³/jam, acuan Q_cool = 0,70·Q_steel − Q_prod ≈ 5,54 MW) dengan kipas berputar pelan & pipa sirkulasi biru.
 * 2. Tank Farm (4 tangki silinder vertikal: 2 gas alam + 2 air pendingin) & Pipe Rack baja.
 * 3. Electrical Substation (Gardu Induk: 2 trafo daya + isolator HV + rumah switchgear).
 *
 * Tanpa jalan aspal hitam, gedung kantor, parkiran mobil, maupun pepohonan agar
 * komposisi maket arsitektur tetap bersih, fokus, dan bebas z-fighting.
 */

/* =============== 1. COOLING TOWER 2 SEL (CT-402, SISI BELAKANG) =============== */

function TwoCellCoolingTower() {
  const fanRefs = useRef([]);
  const lastSimTimeRef = useRef(-1);
  const fanXs = [17.4, 21.6];
  const cladTex = useMemo(() => getFurnaceCladdingTextures(4, 1), []);

  const louvers = useMemo(() => {
    const out = [];
    for (let i = 0; i < 6; i++) {
      const y = 0.95 + i * 0.52;
      out.push({ position: [19.5, y, -13.36] });
      out.push({ position: [19.5, y, -17.64] });
    }
    return out;
  }, []);

  const sleepers = useMemo(() => {
    const out = [];
    for (let x = -8; x <= 12; x += 3.2) out.push({ position: [x, 0.16, -12.3] });
    return out;
  }, []);

  // Sinkronisasi penuh dengan simState.simTime (berhenti saat Pause, ikut 0.5x/1x/2x, kembali ke 0 saat Reset)
  useFrame(() => {
    const t = simState.simTime;
    if (lastSimTimeRef.current === t) return;
    lastSimTimeRef.current = t;
    for (let i = 0; i < 2; i++) {
      const f = fanRefs.current[i];
      if (f) f.rotation.y = t * 1.8 * (1 + i * 0.08);
    }
  });

  return (
    <group>
      {/* Basin & badan utama 2 sel (dark industrial slate matte) */}
      <Box size={[9.2, 0.44, 4.8]} position={[19.5, 0.27, -15.5]} color={C.concrete} roughness={0.9} castShadow={false} />
      <Box
        size={[8.6, 4.3, 4.2]}
        position={[19.5, 2.62, -15.5]}
        color="#2E3847"
        metalness={0.16}
        roughness={0.96}
        envMapIntensity={0.2}
        map={cladTex.map}
        roughnessMap={cladTex.roughnessMap}
        bumpMap={cladTex.bumpMap}
        bumpScale={0.005}
        castShadow
      />
      <Box size={[8.72, 0.28, 4.32]} position={[19.5, 0.62, -15.5]} color={C.waterDark} metalness={0.18} roughness={0.72} envMapIntensity={0.24} castShadow={false} />
      <Box size={[0.16, 4.36, 4.28]} position={[19.5, 2.62, -15.5]} color="#242D3B" metalness={0.18} roughness={0.88} envMapIntensity={0.2} castShadow={false} />
      <Box size={[8.78, 0.3, 4.36]} position={[19.5, 4.78, -15.5]} color={C.water} metalness={0.18} roughness={0.72} envMapIntensity={0.24} castShadow={false} />

      {/* Kisi louvers (InstancedMesh baja gelap kontras) */}
      <Instanced items={louvers} castShadow={false} receiveShadow={false}>
        <boxGeometry args={[8.0, 0.18, 0.07]} />
        <meshStandardMaterial color="#1E2734" metalness={0.2} roughness={0.86} envMapIntensity={0.2} />
      </Instanced>

      {/* 2 Fan Shroud & kipas berputar pelan */}
      {fanXs.map((x, idx) => (
        <group key={x} position={[x, 4.92, -15.5]}>
          <Cyl radiusTop={1.32} radiusBottom={1.48} height={1.15} position={[0, 0.57, 0]} openEnded color="#3B4656" metalness={0.18} roughness={0.88} envMapIntensity={0.2} side={THREE.DoubleSide} castShadow={false} />
          <Cyl radius={1.36} height={0.14} position={[0, 1.16, 0]} color={C.waterDark} metalness={0.18} roughness={0.72} envMapIntensity={0.24} castShadow={false} />
          <group ref={(el) => (fanRefs.current[idx] = el)} position={[0, 0.55, 0]} userData={{ noBatch: true }}>
            {[0, Math.PI / 3, (2 * Math.PI) / 3].map((ang) => (
              <Box key={ang} size={[2.4, 0.05, 0.24]} rotation={[0, ang, 0]} color={C.slate700} castShadow={false} />
            ))}
            <Cyl radius={0.18} height={0.25} color={C.slate800} castShadow={false} />
          </group>
        </group>
      ))}

      {/* Pipa sirkulasi biru menuju Cooling Bed & Descaler */}
      <Pipe points={[[16.0, 0.7, -13.4], [16.0, 0.7, -10.6]]} radius={0.16} color={C.water} />
      <Pipe points={[[17.2, 0.7, -13.4], [17.2, 0.7, -10.6]]} radius={0.14} color={C.waterDark} />
      <Pipe
        points={[[15.1, 0.6, -14.2], [15.1, 0.6, -12.3], [-10.0, 0.6, -12.3], [-10.0, 0.6, -9.6]]}
        radius={0.16}
        color={C.water}
      />
      <Instanced items={sleepers} castShadow={false} receiveShadow={false}>
        <boxGeometry args={[0.25, 0.28, 0.9]} />
        <meshStandardMaterial color={C.concrete} metalness={0.04} roughness={0.92} />
      </Instanced>
    </group>
  );
}

/* =============== 2. TANK FARM (4 TANGKI) & PIPE RACK =============== */

function TankFarmAndPipeRack() {
  const paintTex = useMemo(() => getIndustrialPaintTextures(2, 2), []);
  const tanks = [
    { x: -27.5, r: 1.4, h: 5.2, band: C.gas },
    { x: -23.8, r: 1.4, h: 5.2, band: C.gas },
    { x: -19.0, r: 1.5, h: 5.8, band: C.water },
    { x: -15.2, r: 1.5, h: 5.8, band: C.water },
  ];

  const { rackCols, rackBeams } = useMemo(() => {
    const cols = [];
    const beams = [];
    for (let x = -27.5; x <= -15.0; x += 3.1) {
      cols.push({ position: [x, 2.4, -13.4] });
      cols.push({ position: [x, 2.4, -12.4] });
      beams.push({ position: [x, 3.55, -12.9] });
      beams.push({ position: [x, 4.4, -12.9] });
    }
    for (let z = -11.0; z <= -7.2; z += 1.9) {
      cols.push({ position: [-22.4, BASE_SLAB_Y + 2.35, z] });
      cols.push({ position: [-21.2, BASE_SLAB_Y + 2.35, z] });
      beams.push({ position: [-21.8, 3.55, z], rotation: [0, Math.PI / 2, 0] });
      beams.push({ position: [-21.8, 4.4, z], rotation: [0, Math.PI / 2, 0] });
    }
    return { rackCols: cols, rackBeams: beams };
  }, []);

  return (
    <group>
      {/* Dinding bund beton gelap rendah di sekeliling 4 tangki */}
      <Box size={[17.2, 0.24, 5.0]} position={[-21.4, 0.17, -16.2]} color={C.concreteTop} castShadow={false} />
      <Box size={[17.2, 0.5, 0.16]} position={[-21.4, 0.35, -13.8]} color={C.slate700} castShadow={false} />
      <Box size={[17.2, 0.5, 0.16]} position={[-21.4, 0.35, -18.6]} color={C.slate700} castShadow={false} />

      {/* 4 Tangki Silinder Vertikal Besar belakang Z2–Z3 (dark slate matte #333F50) */}
      {tanks.map((tk) => (
        <group key={tk.x} position={[tk.x, 0.29, -16.2]}>
          <Cyl
            radius={tk.r}
            height={tk.h}
            position={[0, tk.h / 2, 0]}
            color="#333F50"
            metalness={0.16}
            roughness={0.88}
            envMapIntensity={0.2}
            bumpMap={paintTex.bumpMap}
            bumpScale={0.003}
            castShadow
          />
          <Cyl radius={tk.r + 0.035} height={0.48} position={[0, tk.h * 0.72, 0]} color={tk.band} metalness={0.18} roughness={0.68} envMapIntensity={0.25} castShadow={false} />
          <Cyl radius={tk.r + 0.02} height={0.12} position={[0, 0.28, 0]} color="#242D3B" metalness={0.16} roughness={0.88} envMapIntensity={0.18} castShadow={false} />
          <Cyl radiusTop={tk.r * 0.3} radiusBottom={tk.r} height={0.55} position={[0, tk.h + 0.27, 0]} color="#2A3443" metalness={0.16} roughness={0.88} envMapIntensity={0.2} castShadow={false} />
          <Box size={[0.08, tk.h + 0.1, 0.45]} position={[tk.r + 0.08, tk.h / 2, 0]} color={C.slate700} metalness={0.62} roughness={0.46} castShadow={false} />
        </group>
      ))}

      {/* Rangka Pipe Rack baja struktural (InstancedMesh) */}
      <Instanced items={rackCols} castShadow={false}>
        <boxGeometry args={[0.16, 4.7, 0.16]} />
        <meshStandardMaterial color="#333F50" metalness={0.2} roughness={0.85} envMapIntensity={0.22} />
      </Instanced>
      <Instanced items={rackBeams} castShadow={false}>
        <boxGeometry args={[0.14, 0.16, 1.35]} />
        <meshStandardMaterial color="#2A3443" metalness={0.2} roughness={0.85} envMapIntensity={0.22} />
      </Instanced>

      {/* Pipa Gas Alam (kuning-amber) -> Reheating Furnace */}
      <Pipe
        points={[[-27.5, 4.6, -14.8], [-27.5, 4.6, -12.9], [-21.6, 4.6, -12.9], [-21.6, 4.6, -6.3], [-21.6, 3.2, -6.3]]}
        radius={0.12}
        color={C.gas}
      />
      <Pipe
        points={[[-23.8, 4.6, -14.8], [-23.8, 4.6, -12.7], [-22.0, 4.6, -12.7], [-22.0, 4.6, -6.3]]}
        radius={0.1}
        color={C.gas}
      />

      {/* Pipa Air Pendingin (biru) -> Utilitas & Furnace */}
      <Pipe
        points={[[-15.2, 3.75, -14.7], [-15.2, 3.75, -12.9], [-21.6, 3.75, -12.9], [-21.6, 3.75, -6.4]]}
        radius={0.13}
        color={C.water}
      />
      <Pipe
        points={[[-19.0, 3.75, -14.7], [-19.0, 3.75, -12.7], [-10.0, 3.75, -12.7], [-10.0, 0.6, -12.7]]}
        radius={0.12}
        color={C.waterDark}
      />
    </group>
  );
}

/* =============== 3. ELECTRICAL SUBSTATION (GARDU INDUK) =============== */

function ElectricalSubstation() {
  const paintTex = useMemo(() => getIndustrialPaintTextures(2, 2), []);
  const { fins, insulators } = useMemo(() => {
    const fList = [];
    const insList = [];
    for (const tx of [-2.4, 2.0]) {
      for (let i = -3; i <= 3; i++) {
        fList.push({ position: [tx - 1.45, 1.6, -15.4 + i * 0.28] });
        fList.push({ position: [tx + 1.45, 1.6, -15.4 + i * 0.28] });
      }
      for (const ox of [-0.7, 0, 0.7]) {
        insList.push({ position: [tx + ox, 3.5, -15.85] });
        insList.push({ position: [tx + ox, 3.3, -14.95], scale: [0.75, 0.75, 0.75] });
      }
    }
    return { fins: fList, insulators: insList };
  }, []);

  return (
    <group>
      {/* Pondasi gardu induk beton gelap (dekat Rolling Mill X = -6..+8) */}
      <Box size={[13.6, 0.14, 5.4]} position={[0.9, 0.12, -15.4]} color={C.concreteTop} castShadow={false} />
      <Box size={[13.4, 0.04, 0.08]} position={[0.9, 0.21, -12.8]} color={C.craneYellow} castShadow={false} />
      <Box size={[13.4, 0.04, 0.08]} position={[0.9, 0.21, -18.0]} color={C.craneYellow} castShadow={false} />

      {/* 2 Unit Trafo Daya Besar di belakang F1–F3 (cat logam industri semi-matte bersih, bebas bercak kamuflase) */}
      {[-2.4, 2.0].map((tx) => (
        <group key={tx} position={[tx, 0.19, -15.4]}>
          <Box
            size={[2.6, 2.7, 2.1]}
            position={[0, 1.35, 0]}
            color="#5B6B80"
            metalness={0.3}
            roughness={0.5}
            envMapIntensity={0.95}
            roughnessMap={paintTex.roughnessMap}
            bumpMap={paintTex.bumpMap}
            bumpScale={0.0025}
            castShadow
          />
          <Box size={[2.75, 0.18, 2.25]} position={[0, 2.75, 0]} color={C.slate500} metalness={0.45} roughness={0.46} castShadow={false} />
          <Cyl radius={0.36} height={1.9} axis="x" position={[0, 3.45, 0.55]} color={C.slate400} metalness={0.42} roughness={0.46} castShadow={false} />
          <Box size={[0.12, 0.65, 0.12]} position={[-0.6, 3.05, 0.55]} color={C.slate700} castShadow={false} />
          <Box size={[0.12, 0.65, 0.12]} position={[0.6, 3.05, 0.55]} color={C.slate700} castShadow={false} />
        </group>
      ))}

      <Instanced items={fins} castShadow={false}>
        <boxGeometry args={[0.38, 1.9, 0.08]} />
        <meshStandardMaterial color={C.slate500} metalness={0.35} roughness={0.45} />
      </Instanced>
      <Instanced items={insulators} castShadow={false}>
        <cylinderGeometry args={[0.09, 0.13, 1.15, 10]} />
        <meshStandardMaterial color="#9A3412" roughness={0.4} />
      </Instanced>

      {/* Portal gantry busbar HV minimalis */}
      {[-4.2, -0.2, 3.8].map((x) => (
        <Box key={x} size={[0.18, 5.2, 0.18]} position={[x, 2.72, -16.8]} color={C.slate400} castShadow={false} />
      ))}
      <Box size={[8.4, 0.18, 0.18]} position={[-0.2, 5.22, -16.8]} color={C.slate400} castShadow={false} />
      <Pipe points={[[-3.1, 4.15, -15.85], [-3.1, 5.05, -16.8], [2.7, 5.05, -16.8], [2.7, 4.15, -15.85]]} radius={0.04} color={C.slate700} />

      {/* Rumah Switchgear / GIS di belakang F3–F4 (dark industrial slate matte) */}
      <group position={[5.8, 0.19, -15.4]}>
        <Box
          size={[3.0, 3.3, 4.2]}
          position={[0, 1.65, 0]}
          color="#2C3646"
          metalness={0.16}
          roughness={0.88}
          envMapIntensity={0.2}
          bumpMap={paintTex.bumpMap}
          bumpScale={0.0025}
          castShadow
        />
        <Box size={[3.18, 0.24, 4.38]} position={[0, 3.38, 0]} color="#242D3B" metalness={0.16} roughness={0.88} envMapIntensity={0.18} castShadow={false} />
        <Box size={[3.06, 0.12, 4.26]} position={[0, 2.85, 0]} color={C.orange} castShadow={false} />
        <Box size={[1.1, 2.0, 0.06]} position={[0, 1.05, 2.12]} color={C.slate700} castShadow={false} />
      </group>
      <Box size={[0.75, 0.12, 7.2]} position={[5.8, 2.85, -9.8]} color={C.slate500} castShadow={false} />
      {[-12.2, -9.8, -7.4].map((z) => {
        const y0 = z > -11.4 ? BASE_SLAB_Y : 0.045;
        const h = 2.82 - y0;
        return (
          <group key={z} position={[5.8, y0, z]}>
            <Box size={[0.14, h, 0.14]} position={[0, h / 2, 0]} color={C.slate400} castShadow={false} />
            <Box size={[0.28, 0.04, 0.28]} position={[0, 0.02, 0]} color={C.slate700} metalness={0.62} roughness={0.44} castShadow={false} />
          </group>
        );
      })}
    </group>
  );
}

/* ==================== KOMPONEN UTAMA KAWASAN UTILITAS ==================== */

function FactoryEnvironment() {
  const apronTex = useMemo(() => getConcreteTextures(10, 2), []);
  return (
    <group>
      {/* Pelat apron beton gelap khusus komplek utilitas belakang (Y = 0.045, bebas z-fighting) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.5, 0.045, -15.5]} receiveShadow>
        <planeGeometry args={[64, 7.8]} />
        <meshLambertMaterial color="#B8C4D4" map={apronTex.map} />
      </mesh>
      <TwoCellCoolingTower />
      <TankFarmAndPipeRack />
      <ElectricalSubstation />
    </group>
  );
}

export default memo(FactoryEnvironment);
