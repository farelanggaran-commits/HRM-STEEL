import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BatchedRollerTables,
  BeveledSlab,
  Box,
  Cyl,
  Instanced,
  UNIT_BOX_GEO,
  getUnitCylinderGeometry,
  heatColor,
} from './shared/primitives';
import { BASE_SLAB_Y, C, LINE_Y, PLINTH_Y, ROLLER_Y } from './shared/layout';
import {
  getBrushedSteelTextures,
  getCastIronTextures,
  getFurnaceCladdingTextures,
  getHotMillScaleTextures,
  getIndustrialPaintTextures,
} from './shared/proceduralTextures';
import { simState } from '../../simulation/simulationStore';

/**
 * Zona 4 / Z5 — Walking-Beam Cooling Bed CB-301, Quench Box, Cold Shear SH-302, & Cooling Tower CT-402
 * Upgrade Tahap 2C — Micro-Detail Prosedural:
 * 1. Balok Walking Beam (tetap & gerak) berprofil bergerigi/ber-bevel (ExtrudeGeometry + InstancedMesh)
 *    ditopang rangka baja melintang, pelat angkur ber-baut, poros penggerak eksentrik, rocker arms,
 *    silinder angkat hidrolik (InstancedMesh), & motor reducer.
 * 2. Header pipa pendingin melengkung (TubeGeometry + CatmullRomCurve3) beraksen cyan (#38BDF8),
 *    lengkap dengan katup handwheel, cincin flange, baut heksagonal, braket penyangga, & deretan nozzle
 *    sprayer (InstancedMesh), berkontras dengan batang baja mendingin (#FF5A1F -> baja gelap).
 * 3. Kabinet kontrol lokal ber-bevel dengan pintu berengsel & gagang krom, konduit kabel melengkung
 *    (TubeGeometry) masuk ke rangka bed, LED status mini redup (hijau/amber/cyan), catwalk servis &
 *    railing pengaman, serta perapian bearing block & side guides pada exit roller table.
 */

const BED_X0 = 10.8;
const BED_X1 = 21.6;
const BED_Z0 = 0.85;
const BED_Z1 = 4.6;
const BED_CX = (BED_X0 + BED_X1) / 2;
const BED_CZ = (BED_Z0 + BED_Z1) / 2;
const BED_LEN = BED_X1 - BED_X0; // 10.8
const BED_DEPTH = BED_Z1 - BED_Z0; // 3.75

const BAR_COUNT = 12;
const EXIT_BAR_COUNT = 3;
const COOL_STEEL = new THREE.Color('#334155');
const DARK_RED_STEEL = new THREE.Color('#9A3412');
const HOT_BAR_TINT = new THREE.Color('#FF6A1F');
const BAR_DUMMY = new THREE.Object3D();
const BAR_TMP_COLOR = new THREE.Color();
const BAR_FINAL_COLOR = new THREE.Color();

/**
 * Geometri balok Walking Beam bergerigi halus & ber-bevel (ExtrudeGeometry).
 * Terbentang sepanjang sumbu Z lokal (panjang = depthZ), dengan 12 kantong V-notch di sisi atas (+Y)
 * tempat batang baja duduk dan bergeser bertahap menuju sisi dingin.
 */
function createNotchedWalkingBeamGeometry(depthZ, heightY = 0.18, thickX = 0.068, notches = 12) {
  const halfZ = depthZ / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-halfZ, 0);
  shape.lineTo(halfZ, 0);
  shape.lineTo(halfZ, heightY);

  // Profil bergerigi (sawtooth / V-pocket) sepanjang tepi atas dari +halfZ kembali ke -halfZ
  const margin = 0.14;
  const span = depthZ - margin * 2;
  const step = span / notches;
  const notchDepth = 0.028;

  shape.lineTo(halfZ - margin, heightY);
  for (let i = notches - 1; i >= 0; i--) {
    const zR = -halfZ + margin + (i + 1) * step;
    const zMid = -halfZ + margin + (i + 0.55) * step;
    const zL = -halfZ + margin + i * step;
    shape.lineTo(zR - step * 0.12, heightY);
    shape.lineTo(zMid, heightY - notchDepth);
    shape.lineTo(zL + step * 0.12, heightY);
  }
  shape.lineTo(-halfZ, heightY);
  shape.closePath();

  const bThick = 0.008;
  const extDepth = Math.max(0.02, thickX - bThick * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extDepth,
    bevelEnabled: true,
    bevelThickness: bThick,
    bevelSize: 0.006,
    bevelOffset: 0,
    bevelSegments: 1,
  });
  // Pusatkan ketebalan di Z=0, tinggi di Y=0, lalu putar agar panjang profil mengarah sepanjang sumbu Z dunia
  geo.translate(0, -heightY / 2, -extDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Helper sampling cincin flange & baut heksagonal sepanjang kurva TubeGeometry. */
function samplePipeFlanges(curve, fractions, radius, outFlanges, outBolts, boltsPerFlange = 6) {
  const up = new THREE.Vector3(0, 1, 0);
  const boltR = radius * 1.48;
  for (const t of fractions) {
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, tan);
    const e = new THREE.Euler().setFromQuaternion(q);
    const rot = [e.x, e.y, e.z];
    outFlanges.push({
      position: [pt.x, pt.y, pt.z],
      rotation: rot,
      scale: [radius * 1.82, Math.max(0.032, radius * 0.55), radius * 1.82],
    });
    const ref = Math.abs(tan.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = new THREE.Vector3().crossVectors(tan, ref).normalize();
    const v = new THREE.Vector3().crossVectors(tan, u).normalize();
    for (let b = 0; b < boltsPerFlange; b++) {
      const ang = (b / boltsPerFlange) * Math.PI * 2;
      outBolts.push({
        position: [
          pt.x + (u.x * Math.cos(ang) + v.x * Math.sin(ang)) * boltR,
          pt.y + (u.y * Math.cos(ang) + v.y * Math.sin(ang)) * boltR,
          pt.z + (u.z * Math.cos(ang) + v.z * Math.sin(ang)) * boltR,
        ],
        rotation: rot,
      });
    }
  }
}

function CoolingBars({ kecepatan, suhu = 1200, movingGrateRef }) {
  const barsMeshRef = useRef();
  const exitBarsMeshRef = useRef();
  const phase = useRef(0);
  const exitPhase = useRef(0);
  const lastResetRef = useRef(simState.resetVersion);
  const lastSimTimeRef = useRef(-1);
  const lastSuhuRef = useRef(-1);
  const stateRef = useRef({ kecepatan, suhu });
  stateRef.current = { kecepatan, suhu };
  const unitCyl8 = useMemo(() => getUnitCylinderGeometry(8), []);
  const millScaleTex = useMemo(() => getHotMillScaleTextures(3, 1), []);

  // Material batang cooling bed: emissiveMap kerak mill-scale meluruh mulus mengikuti suhu pendinginan tiap instance
  const coolingBarMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FF7A24',
      emissiveMap: millScaleTex.emissiveMap,
      emissiveIntensity: 2.35,
      bumpMap: millScaleTex.bumpMap,
      bumpScale: 0.012,
      metalness: 0.44,
      roughness: 0.48,
      envMapIntensity: 1.05,
    });
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #ifdef USE_INSTANCING_COLOR
          float coolHeatMask = smoothstep(0.14, 0.88, vColor.r - vColor.b * 0.45);
          totalEmissiveRadiance *= coolHeatMask * coolHeatMask;
        #endif`,
      );
    };
    mat.customProgramCacheKey = () => 'cooling-bar-millscale-decay-v1';
    return mat;
  }, [millScaleTex]);

  useEffect(() => () => coolingBarMat.dispose(), [coolingBarMat]);

  useFrame((_, dtRaw) => {
    const isReset = lastResetRef.current !== simState.resetVersion;
    if (isReset) {
      lastResetRef.current = simState.resetVersion;
      phase.current = 0;
      exitPhase.current = 0;
    }

    const { kecepatan: v, suhu: Tf } = stateRef.current;
    if (!simState.isPlaying && !isReset && lastSimTimeRef.current === simState.simTime && lastSuhuRef.current === Tf) {
      return;
    }
    lastSimTimeRef.current = simState.simTime;
    lastSuhuRef.current = Tf;

    const dt = simState.isPlaying && !isReset ? Math.min(dtRaw, 0.05) * simState.speedMultiplier : 0;

    phase.current = (phase.current + dt * v * 0.011) % 1;
    exitPhase.current = (exitPhase.current + dt * (0.045 * (v / 12))) % 1;
    const zSpan = BED_DEPTH - 0.36;

    // Siklus eliptis lembut walking-beam grate (angkat +Y, geser maju +Z, turun, balik -Z)
    const cycleAngle = phase.current * Math.PI * 16;
    const lift = Math.max(0, Math.sin(cycleAngle)) * 0.038;
    const strokeZ = Math.cos(cycleAngle) * 0.045;

    if (movingGrateRef.current) {
      movingGrateRef.current.position.y = lift;
      movingGrateRef.current.position.z = strokeZ;
    }

    // Penurunan suhu sesuai knowledge/02-engineering-specs.md: masuk pasca-Quench ~620 °C -> keluar 180 °C
    const entryTemp = 620 + (Tf - 1200) * 0.25;
    const exitTemp = 180;

    const barsMesh = barsMeshRef.current;
    if (barsMesh) {
      BAR_DUMMY.rotation.set(0, 0, Math.PI / 2);
      BAR_DUMMY.scale.set(0.045, BED_LEN - 0.4, 0.045);
      for (let i = 0; i < BAR_COUNT; i++) {
        const f = (i / BAR_COUNT + phase.current) % 1; // 0 = sisi masuk panas (Z0), 1 = sisi keluar dingin (Z1)
        BAR_DUMMY.position.set(BED_CX, 0.895 + lift, BED_Z0 + 0.18 + f * zSpan);
        BAR_DUMMY.updateMatrix();
        barsMesh.setMatrixAt(i, BAR_DUMMY.matrix);

        const T = entryTemp - f * (entryTemp - exitTemp);
        const { color, intensity } = heatColor(T, BAR_TMP_COLOR);
        // Pertahankan gradasi kontras tegas oranye panas (#FF5A1F) -> merah bata -> baja dingin gelap (#334155)
        if (intensity > 0) {
          BAR_FINAL_COLOR.copy(HOT_BAR_TINT)
            .lerp(color, 0.38)
            .lerp(DARK_RED_STEEL, Math.min(1, f * 1.45))
            .lerp(COOL_STEEL, Math.pow(f, 0.9));
        } else {
          BAR_FINAL_COLOR.copy(DARK_RED_STEEL).lerp(COOL_STEEL, Math.min(1, 0.4 + f * 0.6));
        }
        barsMesh.setColorAt(i, BAR_FINAL_COLOR);
      }
      barsMesh.instanceMatrix.needsUpdate = true;
      if (barsMesh.instanceColor) barsMesh.instanceColor.needsUpdate = true;
    }

    // Batang produk jadi (180 °C, baja gelap) bergerak di exit roller table menuju SH-302 & BD-303
    const exitMesh = exitBarsMeshRef.current;
    if (exitMesh) {
      BAR_DUMMY.rotation.set(0, 0, Math.PI / 2);
      BAR_DUMMY.scale.set(0.042, 2.8, 0.042);
      for (let i = 0; i < EXIT_BAR_COUNT; i++) {
        const f = (i / EXIT_BAR_COUNT + exitPhase.current) % 1;
        BAR_DUMMY.position.set(12.6 + f * 12.2, 0.83, 5.35);
        BAR_DUMMY.updateMatrix();
        exitMesh.setMatrixAt(i, BAR_DUMMY.matrix);
      }
      exitMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group userData={{ noBatch: true }}>
      <instancedMesh
        ref={barsMeshRef}
        args={[unitCyl8, coolingBarMat, BAR_COUNT]}
        userData={{ thermalDynamic: true }}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      />
      <instancedMesh
        ref={exitBarsMeshRef}
        args={[unitCyl8, undefined, EXIT_BAR_COUNT]}
        userData={{ thermalDynamic: true }}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#374151" metalness={0.52} roughness={0.58} envMapIntensity={0.34} />
      </instancedMesh>
    </group>
  );
}

function FanBlades({ x }) {
  const ref = useRef();
  const lastT = useRef(-1);
  useFrame(() => {
    const t = simState.simTime;
    if (lastT.current === t || !ref.current) return;
    lastT.current = t;
    ref.current.rotation.y = t * 3.2;
  });
  return (
    <group ref={ref} position={[x, 4.12, -9.1]} userData={{ noBatch: true }}>
      {[0, Math.PI / 2].map((r) => (
        <Box key={r} size={[1.7, 0.04, 0.18]} rotation={[0, r, 0]} color={C.slate700} castShadow={false} />
      ))}
      <Cyl radius={0.12} height={0.2} color={C.slate800} castShadow={false} />
    </group>
  );
}

/** Header Pipa Pendingin Melengkung (TubeGeometry) Cyan (#38BDF8) + Flange + Baut + Nozzle + Braket */
const CoolingBedPipingAndNozzles = memo(function CoolingBedPipingAndNozzles() {
  const cyl10 = useMemo(() => getUnitCylinderGeometry(10), []);
  const paintTex = useMemo(() => getIndustrialPaintTextures(3, 1), []);
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);

  const {
    quenchTube,
    mainHeaderTube,
    sprayRailTube,
    branchTubes,
    conduitTubes,
    flanges,
    flangeBolts,
    pipeBrackets,
    sprayNozzles,
    valveWheels,
  } = useMemo(() => {
    const fl = [];
    const bolts = [];
    const brackets = [];
    const nozzles = [];
    const valves = [];
    const branches = [];

    // 1. Pipa suplai melengkung menuju Quench Box (X = 9.0, Z = -7.0 -> -0.6)
    const quenchCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(9.0, 0.52, -7.0),
        new THREE.Vector3(9.0, 0.52, -1.35),
        new THREE.Vector3(9.0, 1.72, -1.28),
        new THREE.Vector3(9.0, 1.72, -0.64),
        new THREE.Vector3(9.0, 1.48, -0.6),
      ],
      false,
      'catmullrom',
      0.22,
    );
    const qGeo = new THREE.TubeGeometry(quenchCurve, 34, 0.092, 10, false);
    samplePipeFlanges(quenchCurve, [0.08, 0.42, 0.72, 0.94], 0.092, fl, bolts, 6);

    // 2. Header pipa pendingin melengkung utama sepanjang tepi utara bed (Z = 0.58)
    const mainCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(9.0, 0.56, -1.3),
        new THREE.Vector3(10.52, 0.56, -1.25),
        new THREE.Vector3(10.62, 0.56, 0.58),
        new THREE.Vector3(16.2, 0.56, 0.58),
        new THREE.Vector3(21.65, 0.56, 0.58),
      ],
      false,
      'catmullrom',
      0.18,
    );
    const mGeo = new THREE.TubeGeometry(mainCurve, 44, 0.072, 10, false);
    samplePipeFlanges(mainCurve, [0.12, 0.34, 0.56, 0.78, 0.96], 0.072, fl, bolts, 6);

    // 3. Rel header sprayer atas melengkung di sisi masuk panas Cooling Bed (Y = 1.24, Z = 0.76)
    const sprayCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(10.85, 0.56, 0.58),
        new THREE.Vector3(10.85, 1.18, 0.62),
        new THREE.Vector3(11.15, 1.24, 0.74),
        new THREE.Vector3(16.2, 1.24, 0.74),
        new THREE.Vector3(21.4, 1.24, 0.74),
      ],
      false,
      'catmullrom',
      0.22,
    );
    const sGeo = new THREE.TubeGeometry(sprayCurve, 38, 0.044, 8, false);
    samplePipeFlanges(sprayCurve, [0.1, 0.4, 0.7, 0.96], 0.044, fl, bolts, 4);

    // Katup kontrol aliran & 3 pipa cabang melengkung naik dari header bawah ke spray rail
    for (const bx of [13.2, 16.2, 19.2]) {
      const bCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(bx, 0.56, 0.58),
          new THREE.Vector3(bx, 0.88, 0.62),
          new THREE.Vector3(bx, 1.24, 0.74),
        ],
        false,
        'catmullrom',
        0.3,
      );
      branches.push(new THREE.TubeGeometry(bCurve, 12, 0.032, 7, false));
      samplePipeFlanges(bCurve, [0.22, 0.8], 0.032, fl, bolts, 4);
      valves.push({ position: [bx, 0.88, 0.52], rotation: [0, 0, 0] });
    }
    valves.push({ position: [10.85, 0.94, 0.5], rotation: [0, 0, 0] });

    // Braket penyangga pipa dari PLINTH_Y (0.22) ke header bawah (0.56)
    for (let x = 11.2; x <= 21.2; x += 2.0) {
      brackets.push({ position: [x, PLINTH_Y + 0.14, 0.58] });
    }

    // Deretan 14 nozzle sprayer mengarah miring ke sisi panas cooling bed (+Z, -Y)
    for (let i = 0; i < 14; i++) {
      const nx = 11.25 + (i * (21.15 - 11.25)) / 13;
      nozzles.push({
        position: [nx, 1.19, 0.8],
        rotation: [Math.PI * 0.72, 0, 0],
        scale: [0.025, 0.085, 0.025],
      });
    }

    // 4. Konduit kabel kontrol (TubeGeometry) keluar dari Kabinet Kontrol (10.22, 3.15) ke rangka bed & motor
    const c1 = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(10.42, PLINTH_Y + 0.36, 3.05),
        new THREE.Vector3(10.68, PLINTH_Y + 0.16, 2.95),
        new THREE.Vector3(10.92, PLINTH_Y + 0.14, 2.75),
        new THREE.Vector3(11.08, PLINTH_Y + 0.28, 2.72),
      ],
      false,
      'catmullrom',
      0.3,
    );
    const c2 = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(10.42, PLINTH_Y + 0.46, 3.25),
        new THREE.Vector3(10.72, PLINTH_Y + 0.12, 3.38),
        new THREE.Vector3(11.15, PLINTH_Y + 0.12, 3.85),
        new THREE.Vector3(11.45, PLINTH_Y + 0.32, 4.35),
      ],
      false,
      'catmullrom',
      0.3,
    );
    const conduits = [
      new THREE.TubeGeometry(c1, 16, 0.026, 7, false),
      new THREE.TubeGeometry(c2, 18, 0.022, 7, false),
    ];

    return {
      quenchTube: qGeo,
      mainHeaderTube: mGeo,
      sprayRailTube: sGeo,
      branchTubes: branches,
      conduitTubes: conduits,
      flanges: fl,
      flangeBolts: bolts,
      pipeBrackets: brackets,
      sprayNozzles: nozzles,
      valveWheels: valves,
    };
  }, []);

  useEffect(
    () => () => {
      quenchTube.dispose();
      mainHeaderTube.dispose();
      sprayRailTube.dispose();
      branchTubes.forEach((g) => g.dispose());
      conduitTubes.forEach((g) => g.dispose());
    },
    [quenchTube, mainHeaderTube, sprayRailTube, branchTubes, conduitTubes],
  );

  return (
    <group>
      {/* Pipa pendingin melengkung aksen biru cyan (#38BDF8 / #0EA5E9) */}
      <mesh geometry={quenchTube} castShadow={false}>
        <meshStandardMaterial
          color={C.water}
          metalness={0.4}
          roughness={0.32}
          envMapIntensity={1.32}
          roughnessMap={paintTex.roughnessMap}
          bumpMap={paintTex.bumpMap}
          bumpScale={0.006}
        />
      </mesh>
      <mesh geometry={mainHeaderTube} castShadow={false}>
        <meshStandardMaterial
          color={C.waterLight}
          metalness={0.42}
          roughness={0.3}
          envMapIntensity={1.36}
          roughnessMap={paintTex.roughnessMap}
          bumpMap={paintTex.bumpMap}
          bumpScale={0.006}
        />
      </mesh>
      <mesh geometry={sprayRailTube} castShadow={false}>
        <meshStandardMaterial
          color="#38BDF8"
          metalness={0.45}
          roughness={0.28}
          envMapIntensity={1.4}
          roughnessMap={paintTex.roughnessMap}
          bumpMap={paintTex.bumpMap}
          bumpScale={0.006}
        />
      </mesh>
      {branchTubes.map((geo, idx) => (
        <mesh key={`br-${idx}`} geometry={geo} castShadow={false}>
          <meshStandardMaterial color="#38BDF8" metalness={0.42} roughness={0.3} envMapIntensity={1.35} roughnessMap={paintTex.roughnessMap} />
        </mesh>
      ))}

      {/* Konduit kabel kontrol melengkung dari kabinet ke rangka cooling bed */}
      {conduitTubes.map((geo, idx) => (
        <mesh key={`cd-${idx}`} geometry={geo} castShadow={false}>
          <meshStandardMaterial color={C.slate500} metalness={0.72} roughness={0.36} envMapIntensity={1.3} roughnessMap={brushedTex.roughnessMap} />
        </mesh>
      ))}

      {/* Seluruh cincin flange & baut pengikat pipa (InstancedMesh) */}
      <Instanced items={flanges} castShadow={false}>
        <primitive object={cyl10} attach="geometry" />
        <meshStandardMaterial color={C.slate700} metalness={0.68} roughness={0.38} />
      </Instanced>
      <Instanced items={flangeBolts} castShadow={false}>
        <cylinderGeometry args={[0.014, 0.014, 0.048, 6]} />
        <meshStandardMaterial
          color={C.steelBrushed}
          metalness={0.9}
          roughness={0.22}
          envMapIntensity={1.58}
          map={brushedTex.map}
          roughnessMap={brushedTex.roughnessMap}
        />
      </Instanced>

      {/* Braket penyangga pipa header (InstancedMesh) */}
      <Instanced items={pipeBrackets} castShadow={false}>
        <boxGeometry args={[0.1, 0.28, 0.16]} />
        <meshStandardMaterial color={C.slate600} metalness={0.62} roughness={0.44} />
      </Instanced>

      {/* Deretan nozzle sprayer pendingin menghadap ke sisi panas bed (InstancedMesh) */}
      <Instanced items={sprayNozzles} castShadow={false}>
        <coneGeometry args={[1, 1, 8]} />
        <meshStandardMaterial color="#D97706" metalness={0.76} roughness={0.28} />
      </Instanced>

      {/* Roda handwheel katup kontrol aliran (InstancedMesh) */}
      <Instanced items={valveWheels} castShadow={false}>
        <torusGeometry args={[0.085, 0.016, 6, 12]} />
        <meshStandardMaterial color={C.orange} metalness={0.35} roughness={0.42} />
      </Instanced>
    </group>
  );
});

function CoolingBed({ kecepatan = 12, suhu = 1200 }) {
  const movingGrateRef = useRef();
  const castTex = useMemo(() => getCastIronTextures(2, 2), []);
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);
  const cladTex = useMemo(() => getFurnaceCladdingTextures(3, 1), []);
  const paintTex = useMemo(() => getIndustrialPaintTextures(2, 2), []);

  // Geometri balok Walking Beam bergerigi/ber-bevel bersama (tetap & gerak)
  const { fixedBeamGeo, movingBeamGeo } = useMemo(
    () => ({
      fixedBeamGeo: createNotchedWalkingBeamGeometry(BED_DEPTH, 0.18, 0.072, BAR_COUNT),
      movingBeamGeo: createNotchedWalkingBeamGeometry(BED_DEPTH - 0.1, 0.185, 0.066, BAR_COUNT),
    }),
    [],
  );

  useEffect(
    () => () => {
      fixedBeamGeo.dispose();
      movingBeamGeo.dispose();
    },
    [fixedBeamGeo, movingBeamGeo],
  );

  const exitRollerSegments = useMemo(
    () => [
      { from: 11.2, to: 21.74, z: 5.35, width: 1.1, pitch: 0.55, baseAngular: 1.7 },
      { from: 23.06, to: 25.9, z: 5.35, width: 1.1, pitch: 0.55, baseAngular: 1.7 },
    ],
    [],
  );

  const {
    fixedGrates,
    movingGrates,
    pierLegs,
    pierBaseplates,
    pierAnchorBolts,
    crossBeams,
    liftCylBarrels,
    liftCylRods,
    eccentricPedestals,
    servicePosts,
    serviceTopRails,
    serviceMidRails,
    serviceSlats,
    exitBearings,
    exitMotorHoods,
    exitSideGuides,
    louvers,
    towerPosts,
  } = useMemo(() => {
    const fixed = [];
    const moving = [];
    let idx = 0;
    for (let x = BED_X0; x <= BED_X1 + 1e-6; x += 0.36) {
      if (idx % 2 === 0) fixed.push({ position: [x, 0.77, BED_CZ] });
      else moving.push({ position: [x, 0.77, BED_CZ] });
      idx++;
    }

    // Kaki penyangga rangka + baseplate + baut angkur + balok melintang + silinder angkat hidrolik
    const legs = [];
    const plates = [];
    const bolts = [];
    const cross = [];
    const cylB = [];
    const cylR = [];
    const peds = [];
    const pierXs = [11.0, 13.7, 16.2, 18.8, 21.4];

    for (const x of pierXs) {
      cross.push({ position: [x, PLINTH_Y + 0.34, BED_CZ] });
      peds.push({ position: [x, PLINTH_Y + 0.16, BED_CZ] });

      for (const z of [BED_Z0 + 0.2, BED_CZ, BED_Z1 - 0.2]) {
        legs.push({ position: [x, PLINTH_Y + 0.18, z] });
        plates.push({ position: [x, PLINTH_Y + 0.015, z] });
        for (const bdx of [-0.14, 0.14]) {
          for (const bdz of [-0.14, 0.14]) {
            bolts.push({ position: [x + bdx, PLINTH_Y + 0.038, z + bdz] });
          }
        }
      }

      // 2 silinder angkat hidrolik / cam lifter per bentang X di bawah walking beam gerak
      for (const lz of [BED_Z0 + 0.78, BED_Z1 - 0.78]) {
        cylB.push({ position: [x, PLINTH_Y + 0.24, lz] });
        cylR.push({ position: [x, PLINTH_Y + 0.44, lz] });
      }
    }

    // Catwalk servis tipis & railing pengaman di tepi timur (X = 22.05) & tepi barat (X = 10.56)
    const sPosts = [];
    const sTopRails = [];
    const sMidRails = [];
    const sSlats = [];
    const eastDeckY = PLINTH_Y + 0.14;
    const eastX = 22.05;
    // Grating dek catwalk servis timur (Z = 1.05..4.15, bebas Cold Shear Z = 5.35)
    for (let i = 0; i < 16; i++) {
      const z = 1.1 + (i * 3.0) / 15;
      sSlats.push({ position: [eastX, eastDeckY, z] });
    }
    // Tiang & rel pengaman sisi timur luar (X = 22.42) — pisahkan top handrail & mid rail
    for (const z of [1.05, 1.82, 2.6, 3.38, 4.15]) {
      sPosts.push({ position: [22.42, eastDeckY + 0.5, z] });
    }
    sTopRails.push({ position: [22.42, eastDeckY + 0.98, 2.6], scale: [0.034, 0.034, 3.12] });
    sMidRails.push({ position: [22.42, eastDeckY + 0.52, 2.6], scale: [0.034, 0.034, 3.12] });
    // Railing pengaman pendek sisi barat antara Quench & Kabinet Kontrol (X = 10.56, Z = 1.0..2.45)
    for (const z of [1.0, 1.72, 2.45]) {
      sPosts.push({ position: [10.56, PLINTH_Y + 0.5, z] });
    }
    sTopRails.push({ position: [10.56, PLINTH_Y + 0.98, 1.725], scale: [0.034, 0.034, 1.48] });
    sMidRails.push({ position: [10.56, PLINTH_Y + 0.52, 1.725], scale: [0.034, 0.034, 1.48] });

    // Perapian Exit Roller Table (Z = 5.35): pillow-block bearing caps, motor hoods, & side guides
    const eBearings = [];
    const eHoods = [];
    const eGuides = [];
    for (const seg of [
      { from: 11.2, to: 21.74 },
      { from: 23.06, to: 25.9 },
    ]) {
      const len = seg.to - seg.from;
      const cx = (seg.from + seg.to) / 2;
      const n = Math.max(1, Math.round(len / 0.55));
      for (let i = 0; i < n; i++) {
        const rx = seg.from + ((i + 0.5) * len) / n;
        eBearings.push({ position: [rx, ROLLER_Y + 0.02, 5.35 - 0.57] });
        eBearings.push({ position: [rx, ROLLER_Y + 0.02, 5.35 + 0.57] });
        if (i % 3 === 0) {
          eHoods.push({ position: [rx, ROLLER_Y - 0.02, 5.35 + 0.72] });
        }
      }
      // Side guides di sisi selatan (+Z = 5.70) dan utara (-Z = 5.00, rendah di bawah tepi bed agar batang bisa turun)
      eGuides.push({ position: [cx, ROLLER_Y + 0.17, 5.35 + 0.36], scale: [len - 0.16, 0.13, 0.042] });
      if (seg.from > 22.5) {
        eGuides.push({ position: [cx, ROLLER_Y + 0.17, 5.35 - 0.36], scale: [len - 0.16, 0.13, 0.042] });
      }
    }

    const lvs = Array.from({ length: 6 }, (_, i) => ({
      position: [16, 0.82 + i * 0.42, -7.57],
    }));

    const tPosts = [];
    for (const x of [13.1, 14.55, 16.0, 17.45, 18.9]) {
      tPosts.push({ position: [x, 4.12, -7.58] });
      tPosts.push({ position: [x, 4.12, -10.62] });
    }

    return {
      fixedGrates: fixed,
      movingGrates: moving,
      pierLegs: legs,
      pierBaseplates: plates,
      pierAnchorBolts: bolts,
      crossBeams: cross,
      liftCylBarrels: cylB,
      liftCylRods: cylR,
      eccentricPedestals: peds,
      servicePosts: sPosts,
      serviceTopRails: sTopRails,
      serviceMidRails: sMidRails,
      serviceSlats: sSlats,
      exitBearings: eBearings,
      exitMotorHoods: eHoods,
      exitSideGuides: eGuides,
      louvers: lvs,
      towerPosts: tPosts,
    };
  }, []);

  return (
    <group>
      {/* Quench Box TMT (X = +9.0, Z = 0) berpijak solid di PLINTH_Y (dark industrial slate matte) */}
      <group position={[9.0, 0, 0]}>
        <BeveledSlab width={1.18} depth={1.78} height={0.14} bevel={0.02} yBottom={PLINTH_Y} color={C.concrete} />
        <Box size={[1.28, 0.08, 1.56]} position={[0, PLINTH_Y + 0.18, 0]} color="#202936" metalness={0.44} roughness={0.62} envMapIntensity={0.3} castShadow={false} />
        <Box size={[1.2, 1.06, 1.4]} position={[0, PLINTH_Y + 0.22 + 0.53, 0]} color="#2A3442" metalness={0.16} roughness={0.88} envMapIntensity={0.2} castShadow={false} />
        <Box size={[1.24, 0.12, 1.44]} position={[0, 1.08, 0]} color="#0284C7" metalness={0.18} roughness={0.78} envMapIntensity={0.22} castShadow={false} />
        <Box size={[0.05, 0.42, 0.8]} position={[-0.62, LINE_Y, 0]} color={C.slate900} castShadow={false} />
        <Box size={[0.05, 0.42, 0.8]} position={[0.62, LINE_Y, 0]} color={C.slate900} castShadow={false} />
        <Cyl radius={0.11} height={0.22} position={[0, 1.62, -0.35]} color={C.waterDark} metalness={0.22} roughness={0.72} envMapIntensity={0.25} castShadow={false} />
      </group>

      {/* 1. Rangka Bawah Cooling Bed: Pier Legs + Baseplates + Baut Angkur + Cross-Beams + Silinder Angkat */}
      <Instanced items={pierLegs} castShadow={false}>
        <boxGeometry args={[0.24, 0.36, 0.24]} />
        <meshStandardMaterial color={C.slate700} metalness={0.64} roughness={0.42} />
      </Instanced>
      <Instanced items={pierBaseplates} castShadow={false}>
        <boxGeometry args={[0.38, 0.03, 0.38]} />
        <meshStandardMaterial color={C.slate800} metalness={0.68} roughness={0.4} />
      </Instanced>
      <Instanced items={pierAnchorBolts} castShadow={false}>
        <cylinderGeometry args={[0.02, 0.02, 0.04, 6]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.88} roughness={0.24} />
      </Instanced>
      {/* 5 Balok melintang penopang bawah rangka (cross-beams sepanjang Z) */}
      <Instanced items={crossBeams} castShadow={false}>
        <boxGeometry args={[0.22, 0.22, BED_DEPTH - 0.16]} />
        <meshStandardMaterial color={C.slate600} metalness={0.64} roughness={0.42} />
      </Instanced>
      {/* 3 Balok memanjang utama di bawah walking beam */}
      {[BED_Z0 + 0.2, BED_CZ, BED_Z1 - 0.2].map((z) => (
        <Box
          key={z}
          size={[BED_LEN + 0.4, 0.2, 0.22]}
          position={[BED_CX, PLINTH_Y + 0.42, z]}
          color={C.steelCast}
          metalness={0.65}
          roughness={0.4}
          castShadow={false}
        />
      ))}

      {/* Poros Penggerak Eksentrik + Bearing Pedestals + Silinder Angkat Hidrolik + Motor Reducer */}
      <Cyl
        radius={0.08}
        height={BED_LEN + 0.55}
        axis="x"
        position={[BED_CX - 0.15, PLINTH_Y + 0.26, BED_CZ]}
        color="#7A8A9E"
        metalness={0.58}
        roughness={0.56}
        envMapIntensity={0.36}
        map={brushedTex.map}
        bumpMap={brushedTex.bumpMap}
        bumpScale={0.008}
        castShadow={false}
      />
      <Instanced items={eccentricPedestals} castShadow={false}>
        <boxGeometry args={[0.24, 0.32, 0.3]} />
        <meshStandardMaterial color={C.slate800} metalness={0.68} roughness={0.4} />
      </Instanced>
      <Instanced items={liftCylBarrels} castShadow={false}>
        <cylinderGeometry args={[0.085, 0.095, 0.32, 12]} />
        <meshStandardMaterial color={C.orange} metalness={0.34} roughness={0.44} />
      </Instanced>
      <Instanced items={liftCylRods} castShadow={false}>
        <cylinderGeometry args={[0.048, 0.048, 0.24, 10]} />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.92} roughness={0.18} />
      </Instanced>
      {/* Motor & Gearbox Penggerak Walking Beam di ujung barat poros (X = 10.42, Z = BED_CZ) */}
      <group position={[10.42, PLINTH_Y, BED_CZ]}>
        <Box size={[0.42, 0.42, 0.44]} position={[0, 0.24, 0]} color={C.slate700} metalness={0.62} roughness={0.42} castShadow={false} />
        <Cyl radius={0.16} height={0.42} axis="z" position={[-0.08, 0.26, -0.38]} color={C.motor} metalness={0.34} roughness={0.46} castShadow={false} />
      </group>

      {/* Susunan Balok Walking Beam Bergerigi & Ber-Bevel (ExtrudeGeometry + 2 InstancedMesh, anti-silau) */}
      <Instanced items={fixedGrates} castShadow={false}>
        <primitive object={fixedBeamGeo} attach="geometry" />
        <meshStandardMaterial
          color="#3E4B5D"
          metalness={0.52}
          roughness={0.6}
          envMapIntensity={0.34}
          map={castTex.map}
          bumpMap={castTex.bumpMap}
          bumpScale={0.01}
        />
      </Instanced>
      <group ref={movingGrateRef} userData={{ noBatch: true }}>
        <Instanced items={movingGrates} castShadow={false}>
          <primitive object={movingBeamGeo} attach="geometry" />
          <meshStandardMaterial
            color="#76879B"
            metalness={0.56}
            roughness={0.58}
            envMapIntensity={0.34}
            map={brushedTex.map}
            bumpMap={brushedTex.bumpMap}
            bumpScale={0.008}
          />
        </Instanced>
      </group>

      {/* 2. Header Pipa Pendingin Melengkung (TubeGeometry) Cyan (#38BDF8) + Nozzle + Konduit Kabel */}
      <CoolingBedPipingAndNozzles />

      {/* 3. Kabinet Kontrol Lokal Ber-Bevel + Pintu Berengsel & Gagang + LED Status Mini */}
      <group position={[10.22, PLINTH_Y, 3.15]}>
        <BeveledSlab width={0.64} depth={0.94} height={0.1} bevel={0.018} yBottom={0} color={C.slate700} metalness={0.46} roughness={0.6} />
        {/* Enclosure utama ber-bevel + bingkai pintu panel */}
        <Box
          size={[0.52, 1.38, 0.82]}
          position={[0, 0.79, 0]}
          color="#2A3442"
          metalness={0.24}
          roughness={0.78}
          envMapIntensity={0.24}
          bumpMap={paintTex.bumpMap}
          bumpScale={0.007}
        />
        {/* Panel pintu depan menonjol tipis dengan celah gasket gelap */}
        <Box size={[0.04, 1.28, 0.74]} position={[0.265, 0.79, 0]} color="#344052" metalness={0.28} roughness={0.74} envMapIntensity={0.24} castShadow={false} />
        {/* 3 Engsel pintu (kiri pintu, Z = -0.37) & gagang krom vertikal (kanan pintu, Z = +0.31) */}
        {[0.38, 0.79, 1.2].map((hy) => (
          <Cyl key={hy} radius={0.018} height={0.08} position={[0.285, hy, -0.36]} color={C.slate800} metalness={0.75} roughness={0.32} castShadow={false} />
        ))}
        <Box size={[0.032, 0.18, 0.025]} position={[0.3, 0.78, 0.3]} color={C.steelBrushed} metalness={0.9} roughness={0.2} castShadow={false} />
        {/* Tutup miring pelindung (rain canopy) & pita aksen oranye */}
        <Box size={[0.58, 0.08, 0.88]} position={[0.02, 1.52, 0]} rotation={[0, 0, -0.06]} color={C.slate700} metalness={0.55} roughness={0.42} castShadow={false} />
        <Box size={[0.535, 0.065, 0.835]} position={[0, 1.34, 0]} color={C.orange} metalness={0.28} roughness={0.46} castShadow={false} />
        {/* Layar HMI kaca gelap dengan grafik cyan/oranye redup */}
        <Box size={[0.035, 0.36, 0.44]} position={[0.282, 1.06, -0.02]} color="#0B0F19" metalness={0.3} roughness={0.25} castShadow={false} />
        <Box size={[0.015, 0.08, 0.28]} position={[0.302, 1.12, -0.02]} color="#38BDF8" emissive="#38BDF8" emissiveIntensity={2.1} toneMapped={false} castShadow={false} />
        <Box size={[0.015, 0.04, 0.22]} position={[0.302, 0.99, -0.05]} color="#F97316" emissive="#FF7A24" emissiveIntensity={2.4} toneMapped={false} castShadow={false} />
        {/* 3 Indikator LED status mini (hijau, amber, cyan — pinpoint selective bloom) + tombol E-stop */}
        <Cyl radius={0.018} height={0.028} axis="x" position={[0.295, 0.78, -0.2]} color="#10B981" emissive="#10B981" emissiveIntensity={2.6} toneMapped={false} castShadow={false} />
        <Cyl radius={0.018} height={0.028} axis="x" position={[0.295, 0.78, -0.11]} color="#FBBF24" emissive="#F59E0B" emissiveIntensity={2.8} toneMapped={false} castShadow={false} />
        <Cyl radius={0.018} height={0.028} axis="x" position={[0.295, 0.78, -0.02]} color="#38BDF8" emissive="#38BDF8" emissiveIntensity={3.0} toneMapped={false} castShadow={false} />
        <Cyl radius={0.034} height={0.042} axis="x" position={[0.298, 0.76, 0.14]} color="#EF4444" metalness={0.22} roughness={0.45} castShadow={false} />
        {/* Tiang beacon status atas */}
        <Cyl radius={0.022} height={0.26} position={[0, 1.68, -0.25]} color={C.slate600} castShadow={false} />
        <Cyl radius={0.042} height={0.085} position={[0, 1.84, -0.25]} color="#FBBF24" emissive="#F59E0B" emissiveIntensity={2.8} toneMapped={false} castShadow={false} />
      </group>

      {/* Catwalk Servis Tipis & Railing Pengaman Tepi Cooling Bed (gunmetal gelap, oranye-amber redup hanya di top handrail) */}
      <Box size={[0.74, 0.1, 3.16]} position={[22.05, PLINTH_Y + 0.06, 2.6]} color="#2A3442" metalness={0.46} roughness={0.6} envMapIntensity={0.32} castShadow={false} />
      <Instanced items={serviceSlats} castShadow={false}>
        <boxGeometry args={[0.66, 0.03, 0.14]} />
        <meshStandardMaterial color="#2F3A4A" metalness={0.46} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={servicePosts} castShadow={false}>
        <boxGeometry args={[0.038, 1.0, 0.038]} />
        <meshStandardMaterial color="#2D3848" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={serviceMidRails} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color="#334052" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={serviceTopRails} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color="#A85A14" metalness={0.18} roughness={0.82} envMapIntensity={0.22} />
      </Instanced>

      {/* Deretan batang baja bergerak & mendingin di atas walking beam */}
      <CoolingBars kecepatan={kecepatan} suhu={suhu} movingGrateRef={movingGrateRef} />

      {/* Exit roller table digabung ke 1 BatchedRollerTables + Perapian Bearing Block, Side Guides & Motor Hoods */}
      <BatchedRollerTables segments={exitRollerSegments} speedScale={kecepatan / 12} />
      <Instanced items={exitBearings} castShadow={false}>
        <boxGeometry args={[0.19, 0.13, 0.15]} />
        <meshStandardMaterial color="#2B3647" metalness={0.48} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={exitMotorHoods} castShadow={false}>
        <boxGeometry args={[0.26, 0.22, 0.26]} />
        <meshStandardMaterial color={C.motor} metalness={0.24} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={exitSideGuides} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color="#475569" metalness={0.48} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>

      {/* Cold Dividing Shear SH-302 (X = 22.4, Z = 5.35, berpijak tepat di PLINTH_Y) */}
      <group position={[22.4, 0, 5.35]}>
        <BeveledSlab width={1.25} depth={1.85} height={0.16} bevel={0.025} yBottom={PLINTH_Y} color={C.concrete} />
        <Box size={[1.05, 0.1, 1.68]} position={[0, PLINTH_Y + 0.21, 0]} color={C.slate800} metalness={0.48} roughness={0.6} envMapIntensity={0.32} castShadow={false} />
        <Box size={[0.82, 1.54, 0.34]} position={[0, PLINTH_Y + 0.26 + 0.77, 0.68]} color="#475569" metalness={0.5} roughness={0.6} envMapIntensity={0.36} map={castTex.map} />
        <Box size={[0.82, 1.54, 0.34]} position={[0, PLINTH_Y + 0.26 + 0.77, -0.68]} color="#475569" metalness={0.5} roughness={0.6} envMapIntensity={0.36} map={castTex.map} />
        <Box size={[0.94, 0.36, 1.78]} position={[0, PLINTH_Y + 1.98, 0]} color="#334155" metalness={0.48} roughness={0.6} envMapIntensity={0.34} />
        <Cyl radius={0.24} height={0.42} position={[0, PLINTH_Y + 2.34, 0]} color={C.orange} metalness={0.24} roughness={0.56} envMapIntensity={0.36} castShadow={false} />
      </group>

      {/* Induced-Draft Cooling Tower CT-402 (2 sel, Z = -9.1 — dark industrial slate matte) */}
      <group>
        <BeveledSlab width={6.6} depth={3.6} height={0.34} bevel={0.03} x={16} yBottom={BASE_SLAB_Y} z={-9.1} color={C.concrete} />
        <Box
          size={[6.0, 3.14, 3.0]}
          position={[16, BASE_SLAB_Y + 0.34 + 1.57, -9.1]}
          color="#2E3847"
          metalness={0.16}
          roughness={0.96}
          envMapIntensity={0.2}
          map={cladTex.map}
          roughnessMap={cladTex.roughnessMap}
        />
        <Box size={[0.12, 3.18, 3.06]} position={[16, BASE_SLAB_Y + 0.34 + 1.57, -9.1]} color="#242D3B" metalness={0.18} roughness={0.88} envMapIntensity={0.2} castShadow={false} />
        <Box size={[6.08, 0.22, 3.08]} position={[16, BASE_SLAB_Y + 0.48, -9.1]} color={C.waterDark} metalness={0.18} roughness={0.72} envMapIntensity={0.24} castShadow={false} />
        <Instanced items={louvers} castShadow={false}>
          <boxGeometry args={[5.6, 0.15, 0.06]} />
          <meshStandardMaterial color="#1E2734" metalness={0.2} roughness={0.86} envMapIntensity={0.2} />
        </Instanced>
        <Box size={[6.18, 0.22, 3.18]} position={[16, 3.68, -9.1]} color={C.water} metalness={0.18} roughness={0.72} envMapIntensity={0.24} castShadow={false} />
        <Box size={[5.85, 0.04, 0.04]} position={[16, 4.58, -7.58]} color="#A85A14" metalness={0.18} roughness={0.82} envMapIntensity={0.22} castShadow={false} />
        <Box size={[5.85, 0.04, 0.04]} position={[16, 4.58, -10.62]} color="#A85A14" metalness={0.18} roughness={0.82} envMapIntensity={0.22} castShadow={false} />
        <Instanced items={towerPosts} castShadow={false}>
          <boxGeometry args={[0.04, 0.92, 0.04]} />
          <meshStandardMaterial color="#2D3848" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
        </Instanced>
        {[14.5, 17.5].map((x) => (
          <group key={x}>
            <Cyl radiusTop={0.98} radiusBottom={1.08} height={0.86} position={[x, 4.14, -9.1]} openEnded color="#3B4656" metalness={0.18} roughness={0.88} envMapIntensity={0.2} side={THREE.DoubleSide} castShadow={false} />
            <Cyl radius={1.04} height={0.1} position={[x, 4.58, -9.1]} color={C.waterDark} metalness={0.18} roughness={0.72} envMapIntensity={0.24} castShadow={false} />
            <FanBlades x={x} />
          </group>
        ))}
        <group position={[19.8, BASE_SLAB_Y, -7.6]}>
          <BeveledSlab width={1.25} depth={1.05} height={0.2} bevel={0.02} yBottom={0} color={C.concrete} />
          <Cyl radius={0.28} height={0.55} axis="x" position={[-0.22, 0.52, 0]} color={C.waterDark} metalness={0.22} roughness={0.55} castShadow={false} />
          <Cyl radius={0.24} height={0.5} axis="x" position={[0.3, 0.52, 0]} color={C.motor} metalness={0.15} roughness={0.62} castShadow={false} />
        </group>
      </group>
    </group>
  );
}

export default memo(CoolingBed);
