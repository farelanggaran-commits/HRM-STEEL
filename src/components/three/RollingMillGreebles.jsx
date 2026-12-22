import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Box, Instanced, UNIT_BOX_GEO, getUnitCylinderGeometry } from './shared/primitives';
import { C, LINE_Y, PLINTH_Y, STANDS, STAND_WIDTH } from './shared/layout';
import { getBrushedSteelTextures, getIndustrialPaintTextures } from './shared/proceduralTextures';
import { simState } from '../../simulation/simulationStore';

/**
 * RollingMillGreebles.jsx — Detail Pendukung Prosedural Khusus Zona Z4 (Rolling Mill)
 * 1. Sistem Pipa Melengkung (TubeGeometry + CatmullRomCurve3) untuk pendingin air/emulsi (#0EA5E9)
 *    dan saluran hidrolik AGC (#F59E0B), lengkap dengan cincin flange & baut heksagonal InstancedMesh.
 * 2. Platform Inspeksi / Catwalk Baja di sisi operator (+Z = 3.45, bebas benturan bak scrap & kolom)
 *    lengkap dengan kisi dek, railing kuning-abu pengaman, tangga miring, dan meja kontrol operator.
 * 3. Side Guides (pemandu tepi billet/strip), Inter-Stand Looper/Guide Rollers berputar sinkron,
 *    serta header & nozzle semprotan pendingin finishing (F1–F2, F2–F3, F3–F4) + kabut air halus.
 */

const LOOPER_DUMMY = new THREE.Object3D();
const MIST_DUMMY = new THREE.Object3D();

const STAND_POST_TOP = {
  besar: PLINTH_Y + 0.14 + 2.86, // 3.22
  kecil: PLINTH_Y + 0.14 + 2.34, // 2.70
};

const STAND_ZOFF = {
  besar: 1.0,
  kecil: 0.86,
};

/** Helper menghasilkan posisi + rotasi cincin flange & 6 baut keliling di sepanjang kurva TubeGeometry. */
function sampleFlangeAndBolts(curve, fractions, radius, outFlanges, outBolts, boltsPerFlange = 6) {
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
      scale: [radius * 1.85, Math.max(0.032, radius * 0.55), radius * 1.85],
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

/** 1. Sistem Pipa Melengkung (TubeGeometry) Pendingin Emulsi & Hidrolik AGC + Instanced Flanges/Bolts */
const CurvedMillPiping = memo(function CurvedMillPiping() {
  const { coolingTubes, hydraulicTubes, flanges, flangeBolts, valveWheels } = useMemo(() => {
    const cTubes = [];
    const hTubes = [];
    const fl = [];
    const bolts = [];
    const valves = [];

    // Header suplai utama air/emulsi pendingin melengkung dari sisi utilitas (-Z = -6.5) ke manifold Z = -1.85
    const mainCoolCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-5.85, 0.85, -6.5),
        new THREE.Vector3(-5.85, 2.55, -6.35),
        new THREE.Vector3(-5.85, 2.82, -4.1),
        new THREE.Vector3(-5.7, 2.82, -1.88),
        new THREE.Vector3(0.9, 2.82, -1.88),
        new THREE.Vector3(7.35, 2.82, -1.88),
      ],
      false,
      'catmullrom',
      0.25,
    );
    cTubes.push(new THREE.TubeGeometry(mainCoolCurve, 56, 0.082, 10, false));
    sampleFlangeAndBolts(mainCoolCurve, [0.06, 0.28, 0.48, 0.68, 0.86, 0.98], 0.082, fl, bolts, 6);

    // Header suplai utama hidrolik AGC (kuning-amber) sejajar di atas jalur drive (-Z = -1.58)
    const mainHydCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-5.95, 0.42, -3.15),
        new THREE.Vector3(-5.95, 3.55, -3.1),
        new THREE.Vector3(-5.7, 3.62, -1.58),
        new THREE.Vector3(0.5, 3.35, -1.58),
        new THREE.Vector3(7.25, 3.22, -1.58),
      ],
      false,
      'catmullrom',
      0.3,
    );
    hTubes.push(new THREE.TubeGeometry(mainHydCurve, 48, 0.052, 8, false));
    sampleFlangeAndBolts(mainHydCurve, [0.1, 0.34, 0.58, 0.82, 0.97], 0.052, fl, bolts, 4);

    // Pipa cabang melengkung per stand (R1–R3 & F1–F4) untuk pendingin rol + hidrolik AGC
    for (const stand of STANDS) {
      const w = stand.besar ? STAND_WIDTH.besar : STAND_WIDTH.kecil;
      const postTop = stand.besar ? STAND_POST_TOP.besar : STAND_POST_TOP.kecil;
      const zOff = stand.besar ? STAND_ZOFF.besar : STAND_ZOFF.kecil;
      const sprayX = stand.x - w * 0.46;
      const sprayY = LINE_Y + (stand.besar ? 0.16 : 0.12);

      // Cabang gooseneck pendingin emulsi dari header (-1.88) turun ke spray bar rol
      const coolDrop = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(sprayX, 2.82, -1.88),
          new THREE.Vector3(sprayX, 2.68, -1.52),
          new THREE.Vector3(sprayX, 1.82, -1.42),
          new THREE.Vector3(sprayX, sprayY + 0.14, -1.26),
          new THREE.Vector3(sprayX, sprayY, -(zOff - 0.18)),
        ],
        false,
        'catmullrom',
        0.35,
      );
      cTubes.push(new THREE.TubeGeometry(coolDrop, 18, 0.038, 8, false));
      sampleFlangeAndBolts(coolDrop, [0.12, 0.86], 0.038, fl, bolts, 4);

      // Roda katup kontrol (valve handwheel) pada tiap pipa drop pendingin
      valves.push({
        position: [sprayX, 2.02, -1.52],
        rotation: [Math.PI / 2, 0, 0],
      });

      // Saluran hidrolik AGC melengkung dari header atas ke twin silinder screw-down & roll-balance
      const hdrY = stand.besar ? 3.58 : 3.24;
      const hydLoop = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(stand.x + 0.18, hdrY, -1.58),
          new THREE.Vector3(stand.x + 0.18, postTop + 0.92, -zOff * 0.88),
          new THREE.Vector3(stand.x, postTop + 0.86, -zOff * 0.56),
          new THREE.Vector3(stand.x, postTop + 0.72, 0),
          new THREE.Vector3(stand.x, postTop + 0.86, zOff * 0.56),
        ],
        false,
        'catmullrom',
        0.35,
      );
      hTubes.push(new THREE.TubeGeometry(hydLoop, 20, 0.028, 7, false));
      sampleFlangeAndBolts(hydLoop, [0.14, 0.52, 0.9], 0.028, fl, bolts, 4);

      // Pipa hidrolik sisi housing (-Z) turun ke blok silinder roll-balance chock
      const balPipe = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(stand.x + w * 0.34, postTop + 0.2, -(zOff + 0.22)),
          new THREE.Vector3(stand.x + w * 0.42, postTop - 0.55, -(zOff + 0.28)),
          new THREE.Vector3(stand.x + w * 0.38, LINE_Y + 0.18, -(zOff + 0.25)),
          new THREE.Vector3(stand.x + w * 0.22, LINE_Y + 0.12, -zOff),
        ],
        false,
        'catmullrom',
        0.35,
      );
      hTubes.push(new THREE.TubeGeometry(balPipe, 14, 0.024, 6, false));
    }

    return {
      coolingTubes: cTubes,
      hydraulicTubes: hTubes,
      flanges: fl,
      flangeBolts: bolts,
      valveWheels: valves,
    };
  }, []);

  useEffect(
    () => () => {
      coolingTubes.forEach((g) => g.dispose());
      hydraulicTubes.forEach((g) => g.dispose());
    },
    [coolingTubes, hydraulicTubes],
  );

  const cyl10 = useMemo(() => getUnitCylinderGeometry(10), []);
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);
  const paintTex = useMemo(() => getIndustrialPaintTextures(3, 1), []);

  return (
    <group>
      {/* Jalur pipa melengkung pendingin emulsi/air */}
      {coolingTubes.map((geo, idx) => (
        <mesh key={`cool-${idx}`} geometry={geo} castShadow={false} receiveShadow={false}>
          <meshStandardMaterial
            color={C.water}
            metalness={0.42}
            roughness={0.32}
            envMapIntensity={1.32}
            roughnessMap={paintTex.roughnessMap}
            bumpMap={paintTex.bumpMap}
            bumpScale={0.006}
          />
        </mesh>
      ))}

      {/* Jalur pipa melengkung hidrolik AGC & roll-balance */}
      {hydraulicTubes.map((geo, idx) => (
        <mesh key={`hyd-${idx}`} geometry={geo} castShadow={false} receiveShadow={false}>
          <meshStandardMaterial
            color="#D97706"
            metalness={0.56}
            roughness={0.34}
            envMapIntensity={1.35}
            roughnessMap={paintTex.roughnessMap}
            bumpMap={paintTex.bumpMap}
            bumpScale={0.006}
          />
        </mesh>
      ))}

      {/* Seluruh cincin flange sambungan pipa (1 InstancedMesh) */}
      <Instanced items={flanges} castShadow={false}>
        <primitive object={cyl10} attach="geometry" />
        <meshStandardMaterial color={C.slate700} metalness={0.68} roughness={0.38} />
      </Instanced>

      {/* Seluruh baut heksagonal pengikat flange pipa (1 InstancedMesh) */}
      <Instanced items={flangeBolts} castShadow={false}>
        <cylinderGeometry args={[0.015, 0.015, 0.052, 6]} />
        <meshStandardMaterial
          color={C.steelBrushed}
          metalness={0.9}
          roughness={0.22}
          envMapIntensity={1.58}
          map={brushedTex.map}
          roughnessMap={brushedTex.roughnessMap}
        />
      </Instanced>

      {/* Roda handwheel katup kontrol aliran tiap stand (1 InstancedMesh) */}
      <Instanced items={valveWheels} castShadow={false}>
        <torusGeometry args={[0.095, 0.018, 6, 12]} />
        <meshStandardMaterial color={C.orange} metalness={0.35} roughness={0.42} />
      </Instanced>
    </group>
  );
});

/** 2. Catwalk / Platform Inspeksi Baja Sisi Operator (+Z = 3.45) + Railing + Tangga Miring */
const MillInspectionCatwalk = memo(function MillInspectionCatwalk() {
  const DECK_Y = PLINTH_Y + 1.56; // 1.78 m
  const CAT_Z = 3.55;
  const CAT_W = 1.12; // Z ∈ [2.99, 4.11] — bebas bak scrap (Z max 2.82) & bebas kolom portal (Z 6.7)
  const X_START = -5.5;
  const X_END = 7.3;
  const CAT_LEN = X_END - X_START; // 12.8 m
  const CAT_CX = (X_START + X_END) / 2;

  // Tangga akses miring di ujung barat (X = -5.5 turun ke -7.45 pada Z = 3.55)
  const STAIR_RUN = 1.95;
  const STAIR_RISE = DECK_Y - PLINTH_Y; // 1.56 m
  const STAIR_LEN = Math.hypot(STAIR_RUN, STAIR_RISE);
  const STAIR_ANG = Math.atan2(STAIR_RISE, STAIR_RUN);

  const {
    columns,
    baseplates,
    grateSlats,
    railPosts,
    topHorizRails,
    midHorizRails,
    stairTreads,
    stairPosts,
    stairTopRails,
    stairMidRails,
  } = useMemo(() => {
    const cols = [];
    const plates = [];
    const slats = [];
    const posts = [];
    const topRails = [];
    const midRails = [];
    const treads = [];
    const sPosts = [];
    const sTopRails = [];
    const sMidRails = [];

    const colH = DECK_Y - PLINTH_Y - 0.08;
    const colY = PLINTH_Y + colH / 2;
    const colXs = [-5.35, -2.8, -0.25, 2.3, 4.85, 7.15];
    for (const x of colXs) {
      for (const dz of [-CAT_W / 2 + 0.08, CAT_W / 2 - 0.08]) {
        cols.push({ position: [x, colY, CAT_Z + dz] });
        plates.push({ position: [x, PLINTH_Y + 0.02, CAT_Z + dz] });
      }
    }

    // Kisi dek grating baja anti-selip (slats melintang berjarak rapat)
    const slatCount = 52;
    for (let i = 0; i < slatCount; i++) {
      const x = X_START + 0.14 + (i * (CAT_LEN - 0.28)) / (slatCount - 1);
      slats.push({ position: [x, DECK_Y + 0.015, CAT_Z] });
    }

    // Tiang railing vertikal setinggi 1,05 m sepanjang sisi depan (+Z), sisi dalam (-Z), & ujung timur (+X)
    const postH = 1.05;
    const postY = DECK_Y + postH / 2;
    const postStep = 1.28;
    for (let x = X_START; x <= X_END + 0.01; x += postStep) {
      const px = Math.min(x, X_END);
      posts.push({ position: [px, postY, CAT_Z + CAT_W / 2 - 0.04] });
      posts.push({ position: [px, postY, CAT_Z - CAT_W / 2 + 0.04] });
    }
    // Tiang tengah ujung timur (tutup railing timur; ujung barat terbuka ke tangga miring)
    posts.push({ position: [X_END, postY, CAT_Z] });

    // Pisahkan top handrail (oranye-amber redup) & mid rail (gunmetal gelap)
    const topY = DECK_Y + 1.04;
    topRails.push({ position: [CAT_CX, topY, CAT_Z + CAT_W / 2 - 0.04], scale: [CAT_LEN, 0.036, 0.036] });
    topRails.push({ position: [CAT_CX, topY, CAT_Z - CAT_W / 2 + 0.04], scale: [CAT_LEN, 0.036, 0.036] });
    topRails.push({ position: [X_END, topY, CAT_Z], scale: [0.036, 0.036, CAT_W - 0.08] });

    const midY = DECK_Y + 0.54;
    midRails.push({ position: [CAT_CX, midY, CAT_Z + CAT_W / 2 - 0.04], scale: [CAT_LEN, 0.034, 0.034] });
    midRails.push({ position: [CAT_CX, midY, CAT_Z - CAT_W / 2 + 0.04], scale: [CAT_LEN, 0.034, 0.034] });
    midRails.push({ position: [X_END, midY, CAT_Z], scale: [0.034, 0.034, CAT_W - 0.08] });

    // 9 anak tangga miring + tiang & pegangan tangga (ujung barat X = -5.5 -> -7.45)
    const nSteps = 9;
    for (let i = 0; i < nSteps; i++) {
      const frac = (i + 0.5) / nSteps;
      const sx = X_START - frac * STAIR_RUN;
      const sy = DECK_Y - frac * STAIR_RISE;
      treads.push({ position: [sx, sy, CAT_Z] });
    }
    for (const frac of [0.22, 0.58, 0.94]) {
      const sx = X_START - frac * STAIR_RUN;
      const sy = DECK_Y - frac * STAIR_RISE + 0.48;
      sPosts.push({ position: [sx, sy, CAT_Z + CAT_W / 2 - 0.06] });
      sPosts.push({ position: [sx, sy, CAT_Z - CAT_W / 2 + 0.06] });
    }
    const stairMidX = X_START - STAIR_RUN / 2;
    const stairMidY = PLINTH_Y + STAIR_RISE / 2;
    for (const dz of [-CAT_W / 2 + 0.06, CAT_W / 2 - 0.06]) {
      sTopRails.push({
        position: [stairMidX, stairMidY + 0.96, CAT_Z + dz],
        rotation: [0, 0, STAIR_ANG],
        scale: [STAIR_LEN + 0.12, 0.034, 0.034],
      });
      sMidRails.push({
        position: [stairMidX, stairMidY + 0.5, CAT_Z + dz],
        rotation: [0, 0, STAIR_ANG],
        scale: [STAIR_LEN + 0.12, 0.032, 0.032],
      });
    }

    return {
      columns: cols,
      baseplates: plates,
      grateSlats: slats,
      railPosts: posts,
      topHorizRails: topRails,
      midHorizRails: midRails,
      stairTreads: treads,
      stairPosts: sPosts,
      stairTopRails: sTopRails,
      stairMidRails: sMidRails,
    };
  }, [DECK_Y, STAIR_LEN, STAIR_RISE, STAIR_ANG, CAT_CX, CAT_LEN]);

  const stairMidX = X_START - STAIR_RUN / 2;
  const stairMidY = PLINTH_Y + STAIR_RISE / 2;

  return (
    <group>
      {/* Balok stringer tepi dek platform (gunmetal gelap) */}
      <Box size={[CAT_LEN + 0.08, 0.14, 0.08]} position={[CAT_CX, DECK_Y - 0.06, CAT_Z + CAT_W / 2]} color="#2A3442" metalness={0.46} roughness={0.6} envMapIntensity={0.32} castShadow={false} />
      <Box size={[CAT_LEN + 0.08, 0.14, 0.08]} position={[CAT_CX, DECK_Y - 0.06, CAT_Z - CAT_W / 2]} color="#2A3442" metalness={0.46} roughness={0.6} envMapIntensity={0.32} castShadow={false} />
      {/* Toe-board tepi dek (gunmetal gelap — aksen oranye hanya di top handrail) */}
      <Box size={[CAT_LEN, 0.11, 0.025]} position={[CAT_CX, DECK_Y + 0.075, CAT_Z + CAT_W / 2 - 0.03]} color="#202936" metalness={0.46} roughness={0.6} envMapIntensity={0.32} castShadow={false} />
      <Box size={[CAT_LEN, 0.11, 0.025]} position={[CAT_CX, DECK_Y + 0.075, CAT_Z - CAT_W / 2 + 0.03]} color="#202936" metalness={0.46} roughness={0.6} envMapIntensity={0.32} castShadow={false} />

      {/* Stringer miring tangga akses (gunmetal gelap) */}
      {[-CAT_W / 2 + 0.04, CAT_W / 2 - 0.04].map((dz) => (
        <Box
          key={dz}
          size={[STAIR_LEN + 0.14, 0.14, 0.06]}
          position={[stairMidX, stairMidY - 0.04, CAT_Z + dz]}
          rotation={[0, 0, STAIR_ANG]}
          color="#2A3442"
          metalness={0.46}
          roughness={0.6}
          envMapIntensity={0.32}
          castShadow={false}
        />
      ))}

      {/* Kolom penopang platform + pelat angkur (gunmetal gelap, InstancedMesh) */}
      <Instanced items={columns} castShadow={false}>
        <boxGeometry args={[0.11, DECK_Y - PLINTH_Y - 0.08, 0.11]} />
        <meshStandardMaterial color="#2A3442" metalness={0.46} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={baseplates} castShadow={false}>
        <boxGeometry args={[0.24, 0.04, 0.24]} />
        <meshStandardMaterial color="#1C2430" metalness={0.46} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>

      {/* Kisi grating dek catwalk anti-selip gunmetal gelap (InstancedMesh, bebas silau spekular) */}
      <Instanced items={grateSlats} castShadow={false}>
        <boxGeometry args={[0.14, 0.03, CAT_W - 0.08]} />
        <meshStandardMaterial color="#2F3A4A" metalness={0.46} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>

      {/* Anak tangga anti-selip gunmetal gelap (InstancedMesh, bebas silau putih-biru di perbatasan Z3–Z4) */}
      <Instanced items={stairTreads} castShadow={false}>
        <boxGeometry args={[0.24, 0.035, CAT_W - 0.12]} />
        <meshStandardMaterial color="#344052" metalness={0.46} roughness={0.6} envMapIntensity={0.32} />
      </Instanced>

      {/* Tiang railing & mid-rail platform/tangga (baja gunmetal gelap, InstancedMesh) */}
      <Instanced items={railPosts} castShadow={false}>
        <boxGeometry args={[0.042, 1.05, 0.042]} />
        <meshStandardMaterial color="#2D3848" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={stairPosts} castShadow={false}>
        <boxGeometry args={[0.038, 0.96, 0.038]} />
        <meshStandardMaterial color="#2D3848" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={midHorizRails} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color="#334052" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
      </Instanced>
      <Instanced items={stairMidRails} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color="#334052" metalness={0.46} roughness={0.58} envMapIntensity={0.32} />
      </Instanced>

      {/* Top handrail saja beraksen oranye-amber redup (InstancedMesh) */}
      <Instanced items={topHorizRails} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color="#A85A14" metalness={0.18} roughness={0.82} envMapIntensity={0.22} />
      </Instanced>
      <Instanced items={stairTopRails} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color="#A85A14" metalness={0.18} roughness={0.82} envMapIntensity={0.22} />
      </Instanced>

      {/* Konsol Operator Lokal di atas catwalk menghadap zona Finishing Mill */}
      <group position={[2.6, DECK_Y + 0.03, CAT_Z - 0.24]}>
        <Box size={[0.78, 0.92, 0.34]} position={[0, 0.46, 0]} color={C.slate700} metalness={0.55} roughness={0.45} castShadow={false} />
        <Box size={[0.82, 0.12, 0.44]} position={[0, 0.96, -0.04]} rotation={[-0.28, 0, 0]} color={C.slate800} metalness={0.5} roughness={0.4} castShadow={false} />
        {/* Indikator layar HMI tipis (cyan & oranye terkendali tanpa halo silau putih-biru) */}
        <Box size={[0.32, 0.02, 0.18]} position={[-0.16, 1.03, -0.06]} rotation={[-0.28, 0, 0]} color="#0B1220" emissive="#38BDF8" emissiveIntensity={1.05} castShadow={false} />
        <Box size={[0.16, 0.02, 0.06]} position={[0.2, 1.02, -0.04]} rotation={[-0.28, 0, 0]} color="#F97316" emissive="#FF7A24" emissiveIntensity={1.35} castShadow={false} />
      </group>
    </group>
  );
});

/** 3. Inter-Stand Side Guides, Guide/Looper Rollers Berputar, & Finishing Cooling Spray Nozzles */
const InterStandHardware = memo(function InterStandHardware({ kecepatan = 12, cutaway = false }) {
  const looperMeshRef = useRef();
  const mistMeshRef = useRef();
  const anglesRef = useRef(null);
  const lastResetRef = useRef(simState.resetVersion);
  const speedRef = useRef(kecepatan);
  speedRef.current = kecepatan;

  const cyl10 = useMemo(() => getUnitCylinderGeometry(10), []);
  const brushedTex = useMemo(() => getBrushedSteelTextures(2, 1), []);

  // Celah antar-stand di Z4: [xStart, xEnd, isFinishing, guideHalfZ]
  const interStandGaps = useMemo(
    () => [
      { x0: -4.42, x1: -3.58, fin: false, gz: 0.28 }, // R1 -> R2
      { x0: -2.42, x1: -1.58, fin: false, gz: 0.26 }, // R2 -> R3
      { x0: -0.42, x1: 0.12, fin: false, gz: 0.24 }, // R3 -> CS
      { x0: 0.88, x1: 1.58, fin: true, gz: 0.22 }, // CS -> F1
      { x0: 2.42, x1: 3.18, fin: true, gz: 0.2 }, // F1 -> F2
      { x0: 4.02, x1: 4.78, fin: true, gz: 0.18 }, // F2 -> F3
      { x0: 5.62, x1: 6.38, fin: true, gz: 0.17 }, // F3 -> F4
    ],
    [],
  );

  const {
    rearGuides,
    frontGuides,
    guideScrews,
    looperRollers,
    sprayHeaders,
    sprayNozzles,
    mistFans,
  } = useMemo(() => {
    const rGuides = [];
    const fGuides = [];
    const screws = [];
    const loopers = [];
    const headers = [];
    const nozzles = [];
    const mists = [];

    for (const g of interStandGaps) {
      const len = g.x1 - g.x0;
      const cx = (g.x0 + g.x1) / 2;
      const guideLen = Math.max(0.32, len - 0.14);

      // Plat pemandu tepi (side guides) di kiri (-Z) & kanan (+Z) sumbu strip pada LINE_Y
      rGuides.push({
        position: [cx, LINE_Y + 0.02, -g.gz],
        scale: [guideLen, 0.17, 0.045],
      });
      fGuides.push({
        position: [cx, LINE_Y + 0.02, g.gz],
        scale: [guideLen, 0.17, 0.045],
      });

      // Batang ulir penyetel lebar guide (kiri & kanan luar)
      screws.push({
        position: [cx, LINE_Y + 0.02, -(g.gz + 0.16)],
        rotation: [Math.PI / 2, 0, 0],
        scale: [0.024, 0.28, 0.024],
      });
      screws.push({
        position: [cx, LINE_Y + 0.02, g.gz + 0.16],
        rotation: [Math.PI / 2, 0, 0],
        scale: [0.024, 0.28, 0.024],
      });

      // Inter-stand pinch/looper roller berputar di tengah celah (posisi Y = 0.80 tepat di bawah jalur panas)
      loopers.push({
        x: cx,
        y: g.fin ? 0.81 : 0.78,
        r: g.fin ? 0.068 : 0.078,
        len: g.gz * 2 - 0.04,
        factor: g.fin ? 6.5 : 3.2,
      });

      // Header & nozzle semprotan pendingin antar-stand finishing (F1–F2, F2–F3, F3–F4)
      if (g.fin && cx > 2.0) {
        headers.push({
          position: [cx, LINE_Y + 0.46, 0],
          rotation: [Math.PI / 2, 0, 0],
          scale: [0.032, 1.05, 0.032],
        });
        // 3 nozzle per celah finishing (menghadap ke bawah menuju jalur baja)
        for (const nz of [-0.14, 0, 0.14]) {
          nozzles.push({
            position: [cx, LINE_Y + 0.4, nz],
            rotation: [Math.PI, 0, 0],
            scale: [0.026, 0.08, 0.026],
          });
        }
        mists.push({ x: cx, y: LINE_Y + 0.22, z: 0 });
      }
    }

    return {
      rearGuides: rGuides,
      frontGuides: fGuides,
      guideScrews: screws,
      looperRollers: loopers,
      sprayHeaders: headers,
      sprayNozzles: nozzles,
      mistFans: mists,
    };
  }, [interStandGaps]);

  if (!anglesRef.current || anglesRef.current.length !== looperRollers.length) {
    anglesRef.current = new Float32Array(looperRollers.length);
  }

  // Inisialisasi matriks looper rollers & mist fans sekali saat mount
  useLayoutEffect(() => {
    const lm = looperMeshRef.current;
    if (lm) {
      for (let i = 0; i < looperRollers.length; i++) {
        const lr = looperRollers[i];
        LOOPER_DUMMY.rotation.order = 'ZXY';
        LOOPER_DUMMY.position.set(lr.x, lr.y, 0);
        LOOPER_DUMMY.rotation.set(Math.PI / 2, 0, 0);
        LOOPER_DUMMY.scale.set(lr.r, lr.len, lr.r);
        LOOPER_DUMMY.updateMatrix();
        lm.setMatrixAt(i, LOOPER_DUMMY.matrix);
      }
      lm.instanceMatrix.needsUpdate = true;
      lm.computeBoundingSphere();
    }

    const mm = mistMeshRef.current;
    if (mm) {
      for (let i = 0; i < mistFans.length; i++) {
        const mf = mistFans[i];
        MIST_DUMMY.position.set(mf.x, mf.y, mf.z);
        MIST_DUMMY.rotation.set(0, 0, 0);
        MIST_DUMMY.scale.set(0.22, 0.34, 0.42);
        MIST_DUMMY.updateMatrix();
        mm.setMatrixAt(i, MIST_DUMMY.matrix);
      }
      mm.instanceMatrix.needsUpdate = true;
      mm.computeBoundingSphere();
    }
  }, [looperRollers, mistFans]);

  useFrame((_, dtRaw) => {
    const isReset = lastResetRef.current !== simState.resetVersion;
    if (isReset) {
      lastResetRef.current = simState.resetVersion;
      anglesRef.current.fill(0);
    } else if (!simState.isPlaying || speedRef.current <= 0) {
      return;
    }

    const dt = isReset ? 0 : Math.min(dtRaw, 0.05) * simState.speedMultiplier;
    const speedScale = speedRef.current / 12;

    const lm = looperMeshRef.current;
    if (lm) {
      for (let i = 0; i < looperRollers.length; i++) {
        const lr = looperRollers[i];
        if (!isReset) {
          anglesRef.current[i] -= Math.min(lr.factor * speedScale * dt, 1.8);
        }
        LOOPER_DUMMY.rotation.order = 'ZXY';
        LOOPER_DUMMY.position.set(lr.x, lr.y, 0);
        LOOPER_DUMMY.rotation.set(Math.PI / 2, 0, anglesRef.current[i]);
        LOOPER_DUMMY.scale.set(lr.r, lr.len, lr.r);
        LOOPER_DUMMY.updateMatrix();
        lm.setMatrixAt(i, LOOPER_DUMMY.matrix);
      }
      lm.instanceMatrix.needsUpdate = true;
    }

    const mm = mistMeshRef.current;
    if (mm) {
      const t = simState.simTime;
      for (let i = 0; i < mistFans.length; i++) {
        const mf = mistFans[i];
        const pulse = 0.88 + 0.16 * Math.sin(t * 7.5 + i * 2.1);
        MIST_DUMMY.position.set(mf.x, mf.y, mf.z);
        MIST_DUMMY.rotation.set(0, 0, 0);
        MIST_DUMMY.scale.set(0.2 * pulse, 0.34, 0.42 * pulse);
        MIST_DUMMY.updateMatrix();
        mm.setMatrixAt(i, MIST_DUMMY.matrix);
      }
      mm.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Side Guides sisi belakang (-Z) selalu tampil */}
      <Instanced items={rearGuides} castShadow={false}>
        <primitive object={UNIT_BOX_GEO} attach="geometry" />
        <meshStandardMaterial color={C.slate600} metalness={0.72} roughness={0.36} />
      </Instanced>

      {/* Side Guides sisi depan (+Z) disembunyikan saat Cutaway agar jalur strip terbuka */}
      {!cutaway && (
        <Instanced items={frontGuides} castShadow={false}>
          <primitive object={UNIT_BOX_GEO} attach="geometry" />
          <meshStandardMaterial color={C.slate600} metalness={0.72} roughness={0.36} />
        </Instanced>
      )}

      {/* Batang ulir penyetel side guides (InstancedMesh) */}
      <Instanced items={guideScrews} castShadow={false}>
        <primitive object={cyl10} attach="geometry" />
        <meshStandardMaterial color={C.steelBrushed} metalness={0.86} roughness={0.26} />
      </Instanced>

      {/* Inter-stand guide/looper rollers berputar sinkron (InstancedMesh dinamis, noBatch) */}
      <group userData={{ noBatch: true }}>
        <instancedMesh
          ref={looperMeshRef}
          args={[cyl10, undefined, looperRollers.length]}
          castShadow={false}
          receiveShadow={false}
        >
          <meshStandardMaterial
            color={C.steelBrushed}
            metalness={0.9}
            roughness={0.22}
            envMapIntensity={1.58}
            map={brushedTex.map}
            roughnessMap={brushedTex.roughnessMap}
            bumpMap={brushedTex.bumpMap}
            bumpScale={0.008}
          />
        </instancedMesh>
      </group>

      {/* Header & Nozzle Semprotan Pendingin Antar-Stand Finishing (F1–F4) */}
      <Instanced items={sprayHeaders} castShadow={false}>
        <primitive object={cyl10} attach="geometry" />
        <meshStandardMaterial color={C.waterLight} metalness={0.45} roughness={0.34} />
      </Instanced>
      <Instanced items={sprayNozzles} castShadow={false}>
        <coneGeometry args={[1, 1, 8]} />
        <meshStandardMaterial color="#D97706" metalness={0.75} roughness={0.3} />
      </Instanced>

      {/* Kipas kabut pendingin halus antar-stand finishing (hideInThermal agar mode Termal IR bersih) */}
      <group userData={{ hideInThermal: true, noBatch: true }}>
        <instancedMesh
          ref={mistMeshRef}
          args={[undefined, undefined, mistFans.length]}
          castShadow={false}
          receiveShadow={false}
        >
          <coneGeometry args={[0.5, 1, 10, 1, true]} />
          <meshBasicMaterial
            color="#BAE6FD"
            transparent
            opacity={0.18}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </instancedMesh>
      </group>
    </group>
  );
});

function RollingMillGreebles({ kecepatan = 12, cutaway = false }) {
  return (
    <group>
      <CurvedMillPiping />
      {!cutaway && <MillInspectionCatwalk />}
      <InterStandHardware kecepatan={kecepatan} cutaway={cutaway} />
    </group>
  );
}

export default memo(RollingMillGreebles);
