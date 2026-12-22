import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BeveledSlab, Box, Cyl, Instanced, NO_CLIP, Pipe } from './shared/primitives';
import { BASE_SLAB_Y, C, LINE_Y, PLINTH_Y } from './shared/layout';
import {
  getFurnaceCladdingTextures,
  getIndustrialPaintTextures,
} from './shared/proceduralTextures';
import { simState } from '../../simulation/simulationStore';

/**
 * Zona 2b / Z3 — High-Pressure Water Descaler DS-201 (X −12 s.d. −8, Z −9.75 s.d. +1.80)
 * - Berpijak solid di atas PLINTH_Y = 0.22 dengan plinth beton ber-bevel & baut angkur.
 * - Box pelindung baja ber-rib, tirai anti-cipratan masuk/keluar, header semprot ber-flange.
 * - Mode Cutaway: memotong dinding depan (Z = +0.85) memperlihatkan 2 pasang header
 *   nozzle flat-jet atas-bawah + kerucut semprotan air 180 bar & saluran scale pit.
 * - Pompa HP + motor bersirip & tangki air sirkulasi di sisi belakang (Z = -6.1 & -8.4).
 */
const CX = -10;
const MIST_COUNT = 36;
/** Dummy Object3D di luar useFrame agar nol alokasi per frame pada InstancedMesh uap descaler. */
const MIST_DUMMY = new THREE.Object3D();
const DESCALER_CUT_PLANES = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.85)];

function DescalerMist({ kecepatan = 12 }) {
  const meshRef = useRef();
  const matRef = useRef();
  const jetMatRefs = useRef([]);
  const speedRef = useRef(kecepatan);
  speedRef.current = kecepatan;
  const lastStateRef = useRef({ t: -1, boost: -1, spd: -1 });

  const seeds = useMemo(
    () =>
      Array.from({ length: MIST_COUNT }, (_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const angle = (i * 2.39996) % (Math.PI * 2);
        return {
          phase: i / MIST_COUNT + ((i * 17) % 10) * 0.03,
          speed: 0.55 + ((i * 13) % 7) * 0.08,
          originX: CX + side * (1.42 + ((i * 7) % 5) * 0.12),
          spreadX: Math.cos(angle) * 0.38,
          spreadZ: Math.sin(angle) * 0.82,
          baseScale: 0.62 + ((i * 11) % 6) * 0.14,
        };
      }),
    [],
  );

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const simT = simState.simTime;
    const activeBoost = simState.descalerActive; // 0..1 memuncak halus saat billet/pulsa melintas Descaler
    const spd = speedRef.current;
    if (
      lastStateRef.current.t === simT &&
      lastStateRef.current.boost === activeBoost &&
      lastStateRef.current.spd === spd
    ) {
      return;
    }
    lastStateRef.current.t = simT;
    lastStateRef.current.boost = activeBoost;
    lastStateRef.current.spd = spd;

    const t = simT * (0.72 + spd * 0.045);
    const scaleBoost = 0.65 + 0.5 * activeBoost;
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.1);

    if (matRef.current) {
      matRef.current.opacity = 0.2 + 0.28 * activeBoost;
    }
    for (let j = 0; j < jetMatRefs.current.length; j++) {
      const jm = jetMatRefs.current[j];
      if (jm) {
        jm.opacity = 0.14 + 0.3 * activeBoost;
      }
    }

    for (let i = 0; i < MIST_COUNT; i++) {
      const s = seeds[i];
      const life = (t * s.speed + s.phase) % 1;
      const rise = life * (1.12 + 0.34 * activeBoost);
      const expand = 0.32 + life * 1.18;
      const sc = s.baseScale * Math.sin(life * Math.PI) * pulse * scaleBoost;

      MIST_DUMMY.position.set(
        s.originX + s.spreadX * expand,
        LINE_Y - 0.08 + rise,
        s.spreadZ * expand,
      );
      MIST_DUMMY.scale.setScalar(Math.max(0.01, sc));
      MIST_DUMMY.updateMatrix();
      mesh.setMatrixAt(i, MIST_DUMMY.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group userData={{ hideInThermal: true, noBatch: true }}>
      {/* Uap tipis ringan (1 InstancedMesh rendah poligon, responsif saat billet melintas) */}
      <instancedMesh ref={meshRef} args={[undefined, undefined, MIST_COUNT]} castShadow={false} receiveShadow={false}>
        <icosahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial
          ref={matRef}
          color="#E0F2FE"
          emissive="#BAE6FD"
          emissiveIntensity={0.14}
          transparent
          opacity={0.32}
          roughness={0.9}
          depthWrite={false}
        />
      </instancedMesh>
      {/* Tirai semprotan air kipas tipis di mulut masuk & keluar Descaler (2 mesh sangat ringan) */}
      {[-11.38, -8.62].map((x, idx) => (
        <mesh key={x} position={[x, LINE_Y + 0.02, 0]} castShadow={false}>
          <boxGeometry args={[0.04, 0.56, 0.92]} />
          <meshStandardMaterial
            ref={(el) => {
              jetMatRefs.current[idx] = el;
            }}
            color="#DBEAFE"
            emissive="#60A5FA"
            emissiveIntensity={0.18}
            transparent
            opacity={0.26}
            roughness={0.85}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function Descaler({ kecepatan = 12, cutaway = false }) {
  const cladTex = useMemo(() => getFurnaceCladdingTextures(2, 1), []);
  const paintTex = useMemo(() => getIndustrialPaintTextures(2, 2), []);
  const cutPlanes = cutaway ? DESCALER_CUT_PLANES : NO_CLIP;

  const { anchorBolts, nozzles, cornerRibs, hazardStripes } = useMemo(() => {
    const bolts = [];
    for (const dx of [-1.36, -0.46, 0.46, 1.36]) {
      bolts.push({ position: [CX + dx, PLINTH_Y + 0.18, 1.56] });
      bolts.push({ position: [CX + dx, PLINTH_Y + 0.18, -1.56] });
    }
    const noz = [];
    for (const x of [-10.6, -9.4]) {
      for (const z of [-0.42, -0.14, 0.14, 0.42]) {
        noz.push({ position: [x, LINE_Y + 0.48, z] });
        noz.push({ position: [x, LINE_Y - 0.36, z] });
      }
    }
    const ribs = [];
    for (const dx of [-1.48, -0.5, 0.5, 1.48]) {
      ribs.push({ position: [CX + dx, 1.48, 1.525] });
      ribs.push({ position: [CX + dx, 1.48, -1.525] });
    }
    // Marka peringatan kuning-hitam redup di sisi bawah boks Descaler (depan & belakang)
    const stripes = [];
    for (let i = 0; i < 8; i++) {
      const sx = CX - 1.24 + i * 0.354;
      stripes.push({ position: [sx, PLINTH_Y + 0.31, 1.54], rotation: [0, 0, 0.32] });
      stripes.push({ position: [sx, PLINTH_Y + 0.31, -1.54], rotation: [0, 0, -0.32] });
    }
    return { anchorBolts: bolts, nozzles: noz, cornerRibs: ribs, hazardStripes: stripes };
  }, []);

  const BOX_Y0 = PLINTH_Y + 0.18; // 0.40

  return (
    <group>
      {/* Plinth beton ber-bevel di atas PLINTH_Y = 0.22 (X = -11.48..-8.52, bebas roller table) */}
      <BeveledSlab
        width={2.96}
        depth={3.44}
        height={0.18}
        bevel={0.025}
        x={CX}
        yBottom={PLINTH_Y}
        z={0}
        color={C.concrete}
      />
      <Instanced items={anchorBolts} castShadow={false}>
        <cylinderGeometry args={[0.032, 0.032, 0.05, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.85} roughness={0.28} />
      </Instanced>

      {/* Box pelindung descaler (baja gelap matte #26303E dengan tekstur panel & garis rangka tegas) */}
      <Box
        size={[3.0, 2.12, 3.0]}
        position={[CX, BOX_Y0 + 1.06, 0]}
        color="#26303E"
        metalness={0.18}
        roughness={0.96}
        envMapIntensity={0.18}
        map={cladTex.map}
        roughnessMap={cladTex.roughnessMap}
        bumpMap={cladTex.bumpMap}
        bumpScale={0.008}
        clippingPlanes={cutPlanes}
        clipShadows={cutaway}
        side={cutaway ? THREE.DoubleSide : THREE.FrontSide}
      />
      <Box
        size={[3.22, 0.2, 3.22]}
        position={[CX, BOX_Y0 + 2.22, 0]}
        color="#1E2633"
        metalness={0.16}
        roughness={0.9}
        envMapIntensity={0.16}
        clippingPlanes={cutPlanes}
      />
      <Instanced items={cornerRibs} castShadow={false}>
        <boxGeometry args={[0.09, 2.12, 0.07]} />
        <meshStandardMaterial color="#18202C" metalness={0.44} roughness={0.58} clippingPlanes={cutPlanes} />
      </Instanced>
      {/* Garis rangka panel horizontal atas & tengah depan-belakang */}
      {[1.525, -1.525].map((rz) => (
        <group key={rz}>
          <Box size={[3.06, 0.08, 0.06]} position={[CX, BOX_Y0 + 2.04, rz]} color="#18202C" metalness={0.44} roughness={0.58} clippingPlanes={cutPlanes} castShadow={false} />
          <Box size={[3.06, 0.07, 0.06]} position={[CX, BOX_Y0 + 0.52, rz]} color="#18202C" metalness={0.44} roughness={0.58} clippingPlanes={cutPlanes} castShadow={false} />
          {/* Latar gelap marka keselamatan sisi bawah */}
          <Box size={[2.98, 0.16, 0.04]} position={[CX, BOX_Y0 + 0.13, rz]} color="#111827" metalness={0.14} roughness={0.86} envMapIntensity={0.18} clippingPlanes={cutPlanes} castShadow={false} />
        </group>
      ))}
      {/* Marka peringatan kuning-hitam redup di sisi bawah boks Descaler (InstancedMesh) */}
      <Instanced items={hazardStripes} castShadow={false}>
        <boxGeometry args={[0.14, 0.13, 0.032]} />
        <meshStandardMaterial color="#A16207" metalness={0.16} roughness={0.84} envMapIntensity={0.2} clippingPlanes={cutPlanes} />
      </Instanced>

      {/* Celah masuk/keluar billet + bingkai baffle anti-cipratan */}
      {[-11.52, -8.48].map((x) => (
        <group key={x} position={[x, LINE_Y, 0]}>
          <Box size={[0.08, 0.82, 1.24]} color={C.slate700} metalness={0.65} roughness={0.44} castShadow={false} />
          <Box size={[0.1, 0.62, 1.0]} color={C.slate900} metalness={0.4} roughness={0.6} castShadow={false} />
        </group>
      ))}

      {/* Bingkai rangka + panel depan biru-abu redup tanpa kesan terang/datar (terpotong otomatis saat cutaway) */}
      <Box
        size={[1.94, 0.86, 0.05]}
        position={[CX, 1.56, 1.515]}
        color="#151D28"
        metalness={0.42}
        roughness={0.6}
        clippingPlanes={cutPlanes}
        castShadow={false}
      />
      <Box
        size={[1.8, 0.72, 0.05]}
        position={[CX, 1.56, 1.535]}
        color="#24394C"
        emissive="#162A3E"
        emissiveIntensity={0.08}
        metalness={0.16}
        roughness={0.86}
        envMapIntensity={0.18}
        clippingPlanes={cutPlanes}
        castShadow={false}
      />
      <Box
        size={[2.0, 0.075, 0.06]}
        position={[CX, 0.92, 1.53]}
        color="#1B5276"
        metalness={0.16}
        roughness={0.84}
        envMapIntensity={0.18}
        clippingPlanes={cutPlanes}
        castShadow={false}
      />

      {/* Interior header nozzle 180 bar + kerucut jet air saat Cutaway */}
      {cutaway && (
        <group>
          <Pipe points={[[-10.6, LINE_Y + 0.6, -1.1], [-10.6, LINE_Y + 0.6, 0.72]]} radius={0.07} color={C.water} flanges />
          <Pipe points={[[-9.4, LINE_Y + 0.6, -1.1], [-9.4, LINE_Y + 0.6, 0.72]]} radius={0.07} color={C.water} flanges />
          <Pipe points={[[-10.6, LINE_Y - 0.48, -1.1], [-10.6, LINE_Y - 0.48, 0.72]]} radius={0.065} color={C.waterDark} flanges />
          <Pipe points={[[-9.4, LINE_Y - 0.48, -1.1], [-9.4, LINE_Y - 0.48, 0.72]]} radius={0.065} color={C.waterDark} flanges />
          <Instanced items={nozzles} castShadow={false}>
            <cylinderGeometry args={[0.032, 0.045, 0.14, 8]} />
            <meshStandardMaterial color={C.steelBrushed} metalness={0.85} roughness={0.28} />
          </Instanced>
          <group userData={{ hideInThermal: true }}>
            {[-10.6, -9.4].map((x) => (
              <Box
                key={x}
                size={[0.05, 0.72, 0.92]}
                position={[x, LINE_Y + 0.06, 0]}
                color="#BAE6FD"
                emissive="#38BDF8"
                emissiveIntensity={0.35}
                transparent
                opacity={0.42}
                depthWrite={false}
                castShadow={false}
              />
            ))}
          </group>
          <Box size={[3.04, 0.06, 0.06]} position={[CX, BOX_Y0 + 2.12, 0.85]} color={C.orange} castShadow={false} />
        </group>
      )}

      {/* Kabut semprotan air-uap putih-biru */}
      <DescalerMist kecepatan={kecepatan} />

      {/* Header semprot ber-flange di atas box */}
      <Pipe points={[[-10.6, 2.84, -1.3], [-10.6, 2.84, 1.3]]} radius={0.085} color={C.water} flanges />
      <Pipe points={[[-9.4, 2.84, -1.3], [-9.4, 2.84, 1.3]]} radius={0.085} color={C.water} flanges />
      <Pipe points={[[-10.8, 2.84, -1.3], [-8.6, 2.84, -1.3]]} radius={0.11} color={C.water} flanges />

      {/* Pipa suplai dari pompa HP ber-flange */}
      <Pipe
        points={[[-8.6, 2.84, -1.3], [-8.6, 2.84, -5.6], [-8.6, 0.85, -5.6]]}
        radius={0.11}
        color={C.water}
        flanges
      />

      {/* Pompa HP + motor berpijak penuh pada Plinth Tier 2 (Z = -6.74..-5.46, nol overhang) */}
      <group position={[-8.6, 0, -6.1]}>
        <BeveledSlab width={1.18} depth={1.28} height={0.16} bevel={0.02} yBottom={PLINTH_Y} color={C.concrete} />
        <Box size={[1.0, 0.08, 1.16]} position={[0, PLINTH_Y + 0.2, 0]} color={C.slate700} metalness={0.62} roughness={0.44} castShadow={false} />
        <Cyl radius={0.32} height={0.54} axis="z" position={[0, PLINTH_Y + 0.56, 0.3]} color={C.waterDark} metalness={0.22} roughness={0.55} castShadow={false} />
        <Cyl radius={0.12} height={0.16} axis="z" position={[0, PLINTH_Y + 0.56, 0]} color={C.steelBrushed} metalness={0.85} roughness={0.28} castShadow={false} />
        <Cyl radius={0.28} height={0.58} axis="z" position={[0, PLINTH_Y + 0.56, -0.3]} color={C.motor} metalness={0.15} roughness={0.62} castShadow={false} />
      </group>
      <Pipe points={[[-8.6, 0.72, -6.75], [-8.6, 0.72, -7.6], [-8.85, 0.72, -7.9]]} radius={0.1} color={C.water} flanges />

      {/* Tangki air (Z = -8.4) berpijak pada BASE_SLAB_Y = 0.12 (dark slate matte #333F50) */}
      <group position={[CX, 0, -8.4]}>
        <Cyl radius={1.42} height={0.24} position={[0, BASE_SLAB_Y + 0.12, 0]} color={C.concrete} metalness={0.0} roughness={0.92} castShadow={false} />
        <Cyl
          radius={1.2}
          height={3.16}
          position={[0, BASE_SLAB_Y + 0.24 + 1.58, 0]}
          color="#333F50"
          metalness={0.16}
          roughness={0.88}
          envMapIntensity={0.2}
          bumpMap={paintTex.bumpMap}
          bumpScale={0.003}
        />
        <Cyl radius={1.23} height={0.38} position={[0, 2.55, 0]} color={C.water} metalness={0.18} roughness={0.68} envMapIntensity={0.25} castShadow={false} />
        <Cyl radius={1.22} height={0.1} position={[0, 0.6, 0]} color="#242D3B" metalness={0.16} roughness={0.88} envMapIntensity={0.18} castShadow={false} />
        <Cyl radiusTop={0.3} radiusBottom={1.2} height={0.42} position={[0, 3.72, 0]} color="#2A3443" metalness={0.16} roughness={0.88} envMapIntensity={0.2} castShadow={false} />
        <Box size={[0.06, 3.4, 0.42]} position={[-1.25, 2.02, 0]} color={C.slate700} metalness={0.62} roughness={0.46} castShadow={false} />
      </group>
    </group>
  );
}

export default memo(Descaler);
