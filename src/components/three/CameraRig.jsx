import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/** Pose kamera default Mode "Full Kompleks" — sudut isometrik 3/4 menggeser pabrik sedikit ke kanan agar bebas dari HUD kiri. */
export const OVERVIEW_POSITION = [21.0, 26.5, 51.0];
export const OVERVIEW_TARGET = [-4.2, 1.2, -1.2];

/** Pose & FOV khusus Mobile Portrait (< 768px): pusat lini produksi berada tepat di tengah & tampak lebih besar. */
const DESKTOP_FOV = 42;
const PORTRAIT_FOV = 54;
const PORTRAIT_OVERVIEW_POSITION = [12.0, 27.5, 70.0];
const PORTRAIT_OVERVIEW_TARGET = [0.5, 1.2, -0.5];

/** Parameter jalur panning horizontal Kanvas Atas (dolly kiri <-> kanan). */
const PAN_MIN_X = -30;
const PAN_MAX_X = 30;
const PAN_DURATION = 22; // detik untuk 1 arah penuh kiri -> kanan
const PAN_OFFSET_X = 0;
const PAN_FIXED_Y = 26;
const PAN_FIXED_Z = 48;

/** Parameter jalur fly-through CatmullRomCurve3 Kanvas Bawah (Stasiun 01 <-> 06). */
const FLY_DURATION = 26; // detik untuk 1 arah penuh mengikuti aliran baja
const END_HOLD_SECONDS = 1.2; // jeda halus di ujung Stasiun 01 & 06 sebelum berbalik arah (ping-pong)
const REF_ASPECT = 1.65; // selaras viewport 16:9 / 16:10 agar koordinat kamera 03-3d-scene-rules.md presisi

/** Waypoints kurva CatmullRomCurve3 (masuk -> 01 -> 02 -> 03 -> 04 -> 05 -> 06 -> keluar). */
const FLY_POS_POINTS = [
  [-26.5, 8.6, 13.8],
  [-22.5, 8.0, 13.0],
  [-11.5, 7.8, 13.4],
  [-3.2, 6.6, 11.6],
  [9.2, 7.6, 13.4],
  [23.4, 8.2, 14.4],
  [36.8, 8.8, 16.2],
  [39.2, 9.2, 17.0],
];

const FLY_TARGET_POINTS = [
  [-33.0, 1.5, 0.0],
  [-30.0, 1.6, 0.0],
  [-19.0, 2.0, -0.3],
  [-10.0, 1.4, -0.4],
  [1.0, 1.5, -0.3],
  [16.5, 1.3, 2.2],
  [29.8, 2.1, 3.0],
  [32.0, 2.1, 3.0],
];

/**
 * CameraRig — mesin animasi kamera 60fps bebas bentrok dengan OrbitControls:
 * - Satu-satunya pemilik controlsRef.current.target (OrbitControls TIDAK diberi prop target reaktif).
 * - Tidak pernah memanggil camera.lookAt().
 * - Mode ping-pong mulus (0 -> 1 [jeda 1,2s] -> 0) tanpa teleportasi atau sentakan loop.
 * - Zero setState per frame; activeStation diperbarui hanya saat indeks 0..5 benar-benar berubah.
 */
export default function CameraRig({
  controlsRef,
  cancelSignalRef,
  initialTarget = OVERVIEW_TARGET,
  mode = 'overview',
  playing = false,
  manualProgress = 0,
  customPose = null,
  activeStationIndex = 0,
  resetToken = 0,
  onProgressFrame,
  onStationReach,
  onTourComplete,
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);
  const isMobilePortrait = size.width < 768 && aspect < 1.05;

  const { posCurve, targetCurve } = useMemo(
    () => ({
      posCurve: new THREE.CatmullRomCurve3(
        FLY_POS_POINTS.map((p) => new THREE.Vector3(...p)),
        false,
        'centripetal',
        0.5,
      ),
      targetCurve: new THREE.CatmullRomCurve3(
        FLY_TARGET_POINTS.map((p) => new THREE.Vector3(...p)),
        false,
        'centripetal',
        0.5,
      ),
    }),
    [],
  );

  // State animasi murni dalam ref (nol re-render per frame)
  const initializedRef = useRef(false);
  const progressRef = useRef(manualProgress);
  const holdTimerRef = useRef(0);
  const desiredPos = useRef(new THREE.Vector3(...OVERVIEW_POSITION));
  const desiredTarget = useRef(new THREE.Vector3(...initialTarget));
  const tempOffset = useRef(new THREE.Vector3());
  const activeTransitionRef = useRef(false);
  const userTookOverRef = useRef(false);
  const lastStationRef = useRef(activeStationIndex);
  const lastResetTokenRef = useRef(resetToken);
  const wasPlayingRef = useRef(playing);

  // Ekspos fungsi pembatalan instan untuk dipanggil langsung oleh <OrbitControls onStart={...} />
  useEffect(() => {
    if (!cancelSignalRef) return undefined;
    cancelSignalRef.current = () => {
      userTookOverRef.current = true;
      activeTransitionRef.current = false;
    };
    return () => {
      if (cancelSignalRef) cancelSignalRef.current = null;
    };
  }, [cancelSignalRef]);

  const onProgressFrameRef = useRef(onProgressFrame);
  onProgressFrameRef.current = onProgressFrame;
  const onStationReachRef = useRef(onStationReach);
  onStationReachRef.current = onStationReach;
  const onTourCompleteRef = useRef(onTourComplete);
  onTourCompleteRef.current = onTourComplete;

  const px = customPose?.position?.[0];
  const py = customPose?.position?.[1];
  const pz = customPose?.position?.[2];
  const tx = customPose?.target?.[0];
  const ty = customPose?.target?.[1];
  const tz = customPose?.target?.[2];

  // Sesuaikan FOV khusus mobile portrait (< 768px) agar lini produksi tampil lebih besar & utuh; desktop tetap 42°
  useEffect(() => {
    if (!camera.isPerspectiveCamera) return;
    const targetFov = isMobilePortrait ? PORTRAIT_FOV : DESKTOP_FOV;
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, isMobilePortrait]);

  // Inisialisasi target & pose awal tepat 1x saat mount (bukan sebagai prop reaktif!)
  useEffect(() => {
    const controls = controlsRef?.current;
    if (!controls || initializedRef.current) return;
    if (isMobilePortrait && mode === 'overview') {
      const pFactor = THREE.MathUtils.clamp(0.75 / Math.max(0.45, aspect), 0.92, 1.16);
      controls.target.set(...PORTRAIT_OVERVIEW_TARGET);
      camera.position
        .set(...PORTRAIT_OVERVIEW_POSITION)
        .sub(controls.target)
        .multiplyScalar(pFactor)
        .add(controls.target);
    } else {
      controls.target.set(...initialTarget);
    }
    controls.update();
    initializedRef.current = true;
  }, [controlsRef, initialTarget, isMobilePortrait, mode, aspect, camera]);

  // Sinkronkan target kamera HANYA saat perintah eksplisit (resetToken berubah atau auto-play baru dinyalakan)
  useEffect(() => {
    const tokenChanged = resetToken !== lastResetTokenRef.current;
    const startedPlaying = playing && !wasPlayingRef.current;
    const stoppedPlaying = !playing && wasPlayingRef.current;

    lastResetTokenRef.current = resetToken;
    wasPlayingRef.current = playing;

    // Jika auto-play dijeda (tombol Jeda atau drag mouse manual), biarkan kamera diam di tempat
    if (stoppedPlaying && !tokenChanged) {
      activeTransitionRef.current = false;
      return;
    }

    if (tokenChanged || startedPlaying) {
      userTookOverRef.current = false;
      holdTimerRef.current = 0;
    }
    if (userTookOverRef.current) return;

    const factor = THREE.MathUtils.clamp(REF_ASPECT / aspect, 1, 1.55);

    if (mode === 'overview') {
      progressRef.current = 0;
      if (isMobilePortrait) {
        const pFactor = THREE.MathUtils.clamp(0.75 / Math.max(0.45, aspect), 0.92, 1.16);
        desiredTarget.current.set(...PORTRAIT_OVERVIEW_TARGET);
        desiredPos.current
          .set(...PORTRAIT_OVERVIEW_POSITION)
          .sub(desiredTarget.current)
          .multiplyScalar(pFactor)
          .add(desiredTarget.current);
      } else {
        desiredTarget.current.set(...OVERVIEW_TARGET);
        desiredPos.current
          .set(...OVERVIEW_POSITION)
          .sub(desiredTarget.current)
          .multiplyScalar(factor)
          .add(desiredTarget.current);
      }
      activeTransitionRef.current = true;
    } else if (mode === 'pan') {
      if (!playing) {
        progressRef.current = THREE.MathUtils.clamp(manualProgress, 0, 1);
        const x = THREE.MathUtils.lerp(PAN_MIN_X, PAN_MAX_X, progressRef.current);
        const panScale = Math.min(factor, 1.35);
        desiredTarget.current.set(x, 1.5, 0);
        desiredPos.current.set(x + PAN_OFFSET_X, PAN_FIXED_Y * panScale, PAN_FIXED_Z * panScale);
      } else if (startedPlaying && progressRef.current >= 0.96) {
        progressRef.current = 0;
      }
      activeTransitionRef.current = true;
    } else if (mode === 'closeup' && px !== undefined && tx !== undefined) {
      progressRef.current = THREE.MathUtils.clamp((activeStationIndex + 0.5) / 6, 0.04, 0.96);
      lastStationRef.current = activeStationIndex;
      desiredTarget.current.set(tx, ty, tz);
      const closeupScale = isMobilePortrait
        ? THREE.MathUtils.clamp(1.05 / Math.max(0.45, aspect), 1.0, 1.28)
        : Math.min(factor, 1.25);
      desiredPos.current
        .set(px, py, pz)
        .sub(desiredTarget.current)
        .multiplyScalar(closeupScale)
        .add(desiredTarget.current);
      activeTransitionRef.current = true;
    } else if (mode === 'flythrough') {
      if (startedPlaying && progressRef.current >= 0.92) {
        progressRef.current = 0;
      }
      lastStationRef.current = activeStationIndex;
      activeTransitionRef.current = true;
    }
  }, [mode, playing, manualProgress, px, py, pz, tx, ty, tz, activeStationIndex, resetToken, aspect, isMobilePortrait]);

  // Pembatalan transisi otomatis ditangani satu pintu melalui cancelSignalRef dari <OrbitControls onStart={...} />
  // (tanpa pendaftaran ganda addEventListener('start') di useEffect & useFrame).
  useFrame((_, delta) => {
    const controls = controlsRef?.current;
    if (!controls) return;

    if (userTookOverRef.current) return;

    // Pastikan target awal terpasang jika OrbitControls mount belakangan
    if (!initializedRef.current) {
      controls.target.set(...initialTarget);
      controls.update();
      initializedRef.current = true;
    }

    const dt = Math.min(delta, 0.05);
    const factor = THREE.MathUtils.clamp(REF_ASPECT / aspect, 1, 2.1);

    if (playing && mode === 'pan') {
      // 1. Kanvas Atas: Smooth horizontal dolly pan kiri -> kanan (0 -> 1), jeda 1,2s di ujung lalu selesai bersih
      if (holdTimerRef.current > 0) {
        holdTimerRef.current -= dt;
        if (holdTimerRef.current <= 0) {
          activeTransitionRef.current = false;
          onTourCompleteRef.current?.();
          return;
        }
      } else {
        const next = progressRef.current + dt / PAN_DURATION;
        if (next >= 1) {
          progressRef.current = 1;
          holdTimerRef.current = END_HOLD_SECONDS;
        } else {
          progressRef.current = next;
        }
      }

      const t = progressRef.current;
      const x = THREE.MathUtils.lerp(PAN_MIN_X, PAN_MAX_X, t);
      const panScale = Math.min(factor, 1.5);
      desiredTarget.current.set(x, 1.5, 0);
      desiredPos.current.set(x + PAN_OFFSET_X, PAN_FIXED_Y * panScale, PAN_FIXED_Z * panScale);

      onProgressFrameRef.current?.(t);

      const newStation = Math.min(5, Math.floor(t * 6));
      if (newStation !== lastStationRef.current) {
        lastStationRef.current = newStation;
        onStationReachRef.current?.(newStation);
      }

      const smoothFactor = 1 - Math.exp(-3.4 * dt);
      camera.position.lerp(desiredPos.current, smoothFactor);
      controls.target.lerp(desiredTarget.current, smoothFactor);
      controls.update();
      return;
    }

    if (playing && mode === 'flythrough') {
      // 2. Kanvas Bawah: Continuous CatmullRomCurve3 fly-through (01 -> 06), jeda 1,2s di Stasiun 06 lalu selesai bersih
      if (holdTimerRef.current > 0) {
        holdTimerRef.current -= dt;
        if (holdTimerRef.current <= 0) {
          activeTransitionRef.current = false;
          onTourCompleteRef.current?.();
          return;
        }
      } else {
        const next = progressRef.current + dt / FLY_DURATION;
        if (next >= 1) {
          progressRef.current = 1;
          holdTimerRef.current = END_HOLD_SECONDS;
        } else {
          progressRef.current = next;
        }
      }

      const t = progressRef.current;
      posCurve.getPointAt(t, desiredPos.current);
      targetCurve.getPointAt(t, desiredTarget.current);

      const flyScale = Math.min(factor, 1.35);
      if (flyScale > 1.001) {
        tempOffset.current.copy(desiredPos.current).sub(desiredTarget.current).multiplyScalar(flyScale);
        desiredPos.current.copy(desiredTarget.current).add(tempOffset.current);
      }

      const newStation = Math.min(5, Math.floor(t * 6));
      if (newStation !== lastStationRef.current) {
        lastStationRef.current = newStation;
        onStationReachRef.current?.(newStation);
      }

      const smoothFactor = 1 - Math.exp(-3.2 * dt);
      camera.position.lerp(desiredPos.current, smoothFactor);
      controls.target.lerp(desiredTarget.current, smoothFactor);
      controls.update();
      return;
    }

    // 3. Transisi manual mulus (klik stasiun 01–06, geser scrubber, atau Reset Kamera)
    if (!activeTransitionRef.current) return;

    const smoothFactor = 1 - Math.exp(-5.0 * dt);
    camera.position.lerp(desiredPos.current, smoothFactor);
    controls.target.lerp(desiredTarget.current, smoothFactor);
    controls.update();

    if (
      camera.position.distanceToSquared(desiredPos.current) < 1e-4 &&
      controls.target.distanceToSquared(desiredTarget.current) < 1e-4
    ) {
      camera.position.copy(desiredPos.current);
      controls.target.copy(desiredTarget.current);
      controls.update();
      activeTransitionRef.current = false;
    }
  });

  return null;
}
