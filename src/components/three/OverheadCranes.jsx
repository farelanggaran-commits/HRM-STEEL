import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Box, Cyl, IBeam, Instanced } from './shared/primitives';
import StaticMeshBatcher from './shared/StaticMeshBatcher';
import { C } from './shared/layout';
import { simState } from '../../simulation/simulationStore';

/**
 * Overhead Gantry / Bridge Cranes (2 unit) berprofil I-Beam:
 * 1. CR-101 Billet Yard (X = -34.8..-25.6): double I-beam bridge girder + trolley +
 *    cable hoist drum + pulley sheave block + forged double hooks membawa billet baja.
 * 2. CR-304 Warehouse & Bundling (X = +22.8..+28.4): double I-beam bridge girder +
 *    trolley + forged double hooks membawa bundel produk jadi (4 pita pengikat).
 * Tanpa alokasi objek di dalam useFrame.
 */

const RAIL_Y = 6.2;
const Z_MIN = -5.95;
const Z_MAX = 6.35;
const SPAN_Z = Z_MAX - Z_MIN; // 12.3
const MID_Z = (Z_MIN + Z_MAX) / 2;

function RunwayRails({ xMin, xMax }) {
  const len = xMax - xMin;
  const cx = (xMin + xMax) / 2;

  const stiffeners = useMemo(() => {
    const items = [];
    const n = Math.max(3, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) {
      const x = xMin + (i * len) / n;
      items.push({ position: [x, RAIL_Y, Z_MIN] });
      items.push({ position: [x, RAIL_Y, Z_MAX] });
    }
    return items;
  }, [xMin, len]);

  return (
    <group>
      {[Z_MIN, Z_MAX].map((z) => (
        <group key={z}>
          {/* Balok rel runway berprofil I-beam */}
          <IBeam
            length={len}
            height={0.38}
            flangeWidth={0.28}
            flangeThick={0.055}
            webThick={0.07}
            axis="x"
            position={[cx, RAIL_Y, z]}
            color={C.craneYellow}
            metalness={0.2}
            roughness={0.58}
          />
          {/* Rel baja puncak (crane rail cap) */}
          <Box
            size={[len, 0.075, 0.11]}
            position={[cx, RAIL_Y + 0.225, z]}
            color={C.steelBrushed}
            metalness={0.82}
            roughness={0.3}
            castShadow={false}
          />
          {/* Braket gusset penyangga ke kolom gedung */}
          {[xMin + 0.3, cx, xMax - 0.3].map((bx) => (
            <Box
              key={bx}
              size={[0.24, 0.44, 0.44]}
              position={[bx, RAIL_Y - 0.34, z + (z < 0 ? -0.15 : 0.15)]}
              color={C.slate600}
              metalness={0.62}
              roughness={0.44}
              castShadow={false}
            />
          ))}
        </group>
      ))}
      {/* Rib penguat web balok rel runway (InstancedMesh) */}
      <Instanced items={stiffeners} castShadow={false}>
        <boxGeometry args={[0.04, 0.27, 0.24]} />
        <meshStandardMaterial color={C.craneOrange} metalness={0.2} roughness={0.6} />
      </Instanced>
    </group>
  );
}

/** Kait tempa (forged crane hook) + pulley sheave block. */
function HookAssembly({ position }) {
  return (
    <group position={position}>
      {/* Sheave block & pulley guard */}
      <Box
        size={[0.22, 0.26, 0.2]}
        position={[0, 0.16, 0]}
        color={C.craneYellow}
        metalness={0.2}
        roughness={0.58}
        castShadow={false}
      />
      <Cyl
        radius={0.075}
        height={0.24}
        axis="x"
        position={[0, 0.16, 0]}
        color={C.slate800}
        metalness={0.65}
        roughness={0.38}
        castShadow={false}
      />
      {/* Shank kait & pin */}
      <Cyl
        radius={0.035}
        height={0.14}
        axis="y"
        position={[0, -0.02, 0]}
        color={C.steelBrushed}
        metalness={0.85}
        roughness={0.28}
        castShadow={false}
      />
      {/* Lengkungan kait baja tempa (C-hook arc) */}
      <mesh position={[0, -0.14, 0]} rotation={[0, Math.PI / 2, Math.PI * 0.72]} castShadow={false}>
        <torusGeometry args={[0.095, 0.028, 8, 16, Math.PI * 1.45]} />
        <meshStandardMaterial color={C.slate800} metalness={0.75} roughness={0.35} />
      </mesh>
    </group>
  );
}

function AnimatedBridgeCrane({
  xCenter,
  xAmp,
  zCenter,
  zAmp,
  freqX,
  freqZ,
  phase = 0,
  loadType = 'billet',
}) {
  const bridgeRef = useRef();
  const trolleyRef = useRef();
  const lastSimTimeRef = useRef(-1);

  const { girderStiffeners, trolleyWheels, slingCables } = useMemo(() => {
    const stiffs = [];
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const z = Z_MIN + 0.35 + ((SPAN_Z - 0.7) * i) / n;
      stiffs.push({ position: [-0.46, RAIL_Y + 0.68, z] });
      stiffs.push({ position: [0.46, RAIL_Y + 0.68, z] });
    }
    // 4 roda bogie trolley baja di atas rel girder
    const wheels = [];
    for (const gx of [-0.46, 0.46]) {
      for (const gz of [-0.46, 0.46]) {
        wheels.push({ position: [gx, RAIL_Y + 1.04, gz], rotation: [0, 0, Math.PI / 2] });
      }
    }
    // 4 kabel sling baja dari drum hoist ke kedua sheave block
    const cables = [];
    for (const dz of [-0.46, 0.46]) {
      for (const dx of [-0.07, 0.07]) {
        cables.push({ position: [dx, RAIL_Y - 0.05, dz] });
      }
    }
    return { girderStiffeners: stiffs, trolleyWheels: wheels, slingCables: cables };
  }, []);

  useFrame(() => {
    // Tersinkronisasi penuh dengan simState.simTime (early-exit saat Pause, reset bersih saat Reset)
    const t = simState.simTime;
    if (lastSimTimeRef.current === t) return;
    lastSimTimeRef.current = t;
    if (bridgeRef.current) {
      bridgeRef.current.position.x = xCenter + Math.sin(t * freqX) * xAmp;
    }
    if (trolleyRef.current) {
      trolleyRef.current.position.z = zCenter + Math.sin(t * freqZ) * zAmp;
    }
  });

  return (
    <group ref={bridgeRef} position={[xCenter, 0, 0]} userData={{ noBatch: true }}>
      {/* End trucks + roda bogie baja + motor penggerak di kedua rel */}
      {[Z_MIN, Z_MAX].map((z) => (
        <group key={z} position={[0, RAIL_Y + 0.38, z]}>
          <Box
            size={[1.85, 0.28, 0.36]}
            color={C.slate700}
            metalness={0.62}
            roughness={0.44}
            castShadow={false}
          />
          {/* Roda baja di atas rel */}
          {[-0.68, 0.68].map((wx) => (
            <Cyl
              key={wx}
              radius={0.13}
              height={0.16}
              axis="z"
              position={[wx, -0.05, 0]}
              color={C.steelBrushed}
              metalness={0.85}
              roughness={0.28}
              castShadow={false}
            />
          ))}
          {/* Motor penggerak end-truck */}
          <Cyl
            radius={0.11}
            height={0.32}
            axis="x"
            position={[0.72, 0.04, z < 0 ? -0.24 : 0.24]}
            color={C.motor}
            metalness={0.18}
            roughness={0.6}
            castShadow={false}
          />
        </group>
      ))}

      {/* Double I-Beam Bridge Girders (castShadow=false agar shadow map statis bebas bayangan membeku) */}
      <IBeam
        length={SPAN_Z + 0.4}
        height={0.52}
        flangeWidth={0.34}
        flangeThick={0.065}
        webThick={0.075}
        axis="z"
        position={[-0.46, RAIL_Y + 0.68, MID_Z]}
        color={C.craneYellow}
        metalness={0.2}
        roughness={0.58}
        castShadow={false}
      />
      <IBeam
        length={SPAN_Z + 0.4}
        height={0.52}
        flangeWidth={0.34}
        flangeThick={0.065}
        webThick={0.075}
        axis="z"
        position={[0.46, RAIL_Y + 0.68, MID_Z]}
        color={C.craneYellow}
        metalness={0.2}
        roughness={0.58}
        castShadow={false}
      />

      {/* Rel trolley baja di atas kedua girder */}
      {[-0.46, 0.46].map((gx) => (
        <Box
          key={gx}
          size={[0.08, 0.06, SPAN_Z + 0.2]}
          position={[gx, RAIL_Y + 0.97, MID_Z]}
          color={C.steelBrushed}
          metalness={0.82}
          roughness={0.3}
          castShadow={false}
        />
      ))}

      {/* Strip aksen pengaman sisi atas girder */}
      <Box
        size={[0.04, 0.08, SPAN_Z + 0.2]}
        position={[0.65, RAIL_Y + 0.84, MID_Z]}
        color={C.craneOrange}
        metalness={0.15}
        roughness={0.62}
        castShadow={false}
      />

      {/* Rib penguat web double girder (InstancedMesh) */}
      <Instanced items={girderStiffeners} castShadow={false}>
        <boxGeometry args={[0.3, 0.39, 0.045]} />
        <meshStandardMaterial color={C.slate700} metalness={0.62} roughness={0.44} />
      </Instanced>

      {/* Trolley, drum hoist, kabel sling, hook tempa, dan spreader bermuatan (batch lokal agar ~90 draw call crane jadi ~6) */}
      <group ref={trolleyRef} position={[0, 0, zCenter]} userData={{ noBatch: true }}>
        {/* Rangka bogie trolley + 4 roda baja (InstancedMesh) */}
        <Box
          size={[1.28, 0.2, 1.24]}
          position={[0, RAIL_Y + 1.14, 0]}
          color={C.slate800}
          metalness={0.65}
          roughness={0.42}
          castShadow={false}
        />
        <Instanced items={trolleyWheels} castShadow={false}>
          <cylinderGeometry args={[0.09, 0.09, 0.12, 12]} />
          <meshStandardMaterial color={C.steelBrushed} metalness={0.85} roughness={0.28} />
        </Instanced>
        {/* Drum hoist kabel silinder + motor & gearbox hoist */}
        <Cyl
          radius={0.22}
          height={0.74}
          axis="z"
          position={[0, RAIL_Y + 1.38, 0]}
          color={C.steelBrushed}
          metalness={0.8}
          roughness={0.32}
          castShadow={false}
        />
        <Cyl
          radius={0.18}
          height={0.42}
          axis="x"
          position={[0.48, RAIL_Y + 1.38, 0.22]}
          color={C.motor}
          metalness={0.18}
          roughness={0.6}
          castShadow={false}
        />
        <Box
          size={[0.34, 0.34, 0.36]}
          position={[-0.42, RAIL_Y + 1.38, 0]}
          color={C.craneOrange}
          metalness={0.18}
          roughness={0.6}
          castShadow={false}
        />

        {/* Empat kabel sling baja (InstancedMesh) */}
        <Instanced items={slingCables} castShadow={false}>
          <cylinderGeometry args={[0.018, 0.018, 2.2, 8]} />
          <meshStandardMaterial color={C.slate700} metalness={0.75} roughness={0.38} />
        </Instanced>

        {/* Dual forged hook & sheave block */}
        <HookAssembly position={[0, RAIL_Y - 1.15, -0.46]} />
        <HookAssembly position={[0, RAIL_Y - 1.15, 0.46]} />

        {/* Spreader beam I-beam mini di bawah kait */}
        <IBeam
          length={1.95}
          height={0.22}
          flangeWidth={0.24}
          flangeThick={0.04}
          webThick={0.05}
          axis="z"
          position={[0, RAIL_Y - 1.46, 0]}
          color={C.craneYellow}
          metalness={0.22}
          roughness={0.55}
        />

        {/* Muatan: billet di Billet Yard atau bundel batang Ø16 mm di area Warehouse */}
        {loadType === 'billet' ? (
          <group position={[0, RAIL_Y - 1.76, 0]}>
            <Box
              size={[4.6, 0.28, 0.28]}
              position={[0, 0, -0.24]}
              color={C.billet}
              metalness={0.55}
              roughness={0.58}
              castShadow={false}
            />
            <Box
              size={[4.6, 0.28, 0.28]}
              position={[0, 0, 0.24]}
              color={C.billet}
              metalness={0.55}
              roughness={0.58}
              castShadow={false}
            />
          </group>
        ) : (
          <group position={[0, RAIL_Y - 1.82, 0]}>
            {[-0.3, 0.3].map((bz) => (
              <group key={bz} position={[0, 0, bz]}>
                <Cyl
                  radius={0.25}
                  height={3.2}
                  axis="x"
                  segments={12}
                  color={C.billet}
                  metalness={0.55}
                  roughness={0.55}
                  castShadow={false}
                />
                {[-1.1, -0.36, 0.36, 1.1].map((sx) => (
                  <Cyl
                    key={sx}
                    radius={0.265}
                    height={0.06}
                    axis="x"
                    segments={12}
                    position={[sx, 0, 0]}
                    color={C.orange}
                    metalness={0.25}
                    roughness={0.55}
                    castShadow={false}
                  />
                ))}
              </group>
            ))}
          </group>
        )}
        <StaticMeshBatcher targetRef={trolleyRef} revision={loadType} skipSelfNoBatch />
      </group>
      <StaticMeshBatcher targetRef={bridgeRef} revision={loadType} skipSelfNoBatch />
    </group>
  );
}

function OverheadCranes() {
  return (
    <group userData={{ thermalAmbient: true }}>
      {/* CR-101 Area Billet Yard kini menjadi Gantry Crane I-Beam mandiri di dalam BilletYard.jsx (tampil di Macro, Cutaway & Studio Z1) */}

      {/* CR-304 Area Bundling & Warehouse (X = +22.8 s.d. +28.4; muatan bundel [23.15..28.05] bebas dinding gudang X = 28.5) */}
      <RunwayRails xMin={22.8} xMax={28.4} />
      <AnimatedBridgeCrane
        xCenter={25.6}
        xAmp={0.85}
        zCenter={0.8}
        zAmp={2.8}
        freqX={0.22}
        freqZ={0.32}
        loadType="bundle"
      />
    </group>
  );
}

export default memo(OverheadCranes);
