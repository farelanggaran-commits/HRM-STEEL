import React, { Component, Suspense, useEffect, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

/**
 * OptionalGLTF.tsx
 * ---------------------------------------------------------------------------
 * Slot opsional ringan untuk mengganti model prosedural (mis. Reheating Furnace
 * atau Rolling Mill Stand) dengan aset `.glb` hasil ekspor CAD / SOLIDWORKS
 * yang diletakkan di `public/models/` tanpa mewajibkan file `.glb` saat build.
 *
 * Contoh penamaan slot standar:
 * - `public/models/reheating-furnace.glb` -> `modelPath="models/reheating-furnace.glb"`
 * - `public/models/rolling-mill-stand.glb` -> `modelPath="models/rolling-mill-stand.glb"`
 *
 * Mekanisme fallback aman:
 * 1. Memeriksa ketersediaan file sekali per URL (di-cache per sesi), memverifikasi
 *    magic header biner GLB (`glTF` / 0x67 0x6C 0x54 0x46) agar SPA HTML fallback
 *    dari dev-server tidak disangka file `.glb`.
 * 2. Melewati fetch saat aplikasi dijalankan langsung via `file://` (offline build).
 * 3. Jika file tidak ada atau gagal dimuat, otomatis merender `children` prosedural.
 * ---------------------------------------------------------------------------
 */

type ProbeStatus = 'idle' | 'available' | 'missing';

const probeCache = new Map<string, ProbeStatus>();
const inflightProbes = new Map<string, Promise<ProbeStatus>>();

function resolveModelUrl(modelPath: string): string {
  const clean = modelPath.replace(/^\/+/, '');
  const base = (import.meta.env?.BASE_URL ?? './').replace(/\/?$/, '/');
  return `${base}${clean}`;
}

async function probeGlbAsset(url: string): Promise<ProbeStatus> {
  const cached = probeCache.get(url);
  if (cached && cached !== 'idle') return cached;

  // Lewati network probe saat offline (file://) atau bila flag aset .glb eksternal belum diaktifkan,
  // mencegah 404 console error & re-render pasca-mount saat menggunakan geometri prosedural 100%.
  const glbEnabled =
    typeof window !== 'undefined' &&
    window.location.protocol !== 'file:' &&
    Boolean((window as unknown as { __HRM_ENABLE_GLB__?: boolean }).__HRM_ENABLE_GLB__);
  if (!glbEnabled) {
    probeCache.set(url, 'missing');
    return 'missing';
  }

  const existing = inflightProbes.get(url);
  if (existing) return existing;

  const task = (async (): Promise<ProbeStatus> => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-3' },
        cache: 'no-store',
      });
      if (!res.ok) {
        probeCache.set(url, 'missing');
        return 'missing';
      }
      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        probeCache.set(url, 'missing');
        return 'missing';
      }
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      // Magic bytes binary glTF 2.0: 'g' 'l' 'T' 'F'
      const isGlb =
        bytes.length >= 4 &&
        bytes[0] === 0x67 &&
        bytes[1] === 0x6c &&
        bytes[2] === 0x54 &&
        bytes[3] === 0x46;

      const status: ProbeStatus = isGlb ? 'available' : 'missing';
      probeCache.set(url, status);
      return status;
    } catch {
      probeCache.set(url, 'missing');
      return 'missing';
    } finally {
      inflightProbes.delete(url);
    }
  })();

  inflightProbes.set(url, task);
  return task;
}

interface ErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class GLTFErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface LoadedGLTFProps {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  clippingPlanes?: THREE.Plane[];
}

function LoadedGLTF({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
  clippingPlanes,
}: LoadedGLTFProps) {
  const gltf = useGLTF(url);

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const clonedMats = mats.map((m) => {
          const copy = m.clone();
          if (clippingPlanes) {
            copy.clippingPlanes = clippingPlanes;
            copy.clipShadows = clippingPlanes.length > 0;
          }
          return copy;
        });
        mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
      }
    });
    return clone;
  }, [gltf.scene, castShadow, receiveShadow, clippingPlanes]);

  useEffect(() => {
    return () => {
      clonedScene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      });
    };
  }, [clonedScene]);

  return (
    <primitive
      object={clonedScene}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
}

export interface OptionalGLTFProps {
  /** Path relatif terhadap `public/`, mis. `models/reheating-furnace.glb` */
  modelPath: string;
  /** Matikan sementara untuk selalu menampilkan geometri prosedural (mis. saat Cutaway). */
  enabled?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  clippingPlanes?: THREE.Plane[];
  /** Geometri prosedural fallback bila file `.glb` belum tersedia di `public/models/`. */
  children: React.ReactNode;
}

function isRuntimeGlbProbeEnabled(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.location.protocol !== 'file:' &&
    Boolean((window as unknown as { __HRM_ENABLE_GLB__?: boolean }).__HRM_ENABLE_GLB__)
  );
}

export default function OptionalGLTF({
  modelPath,
  enabled = true,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
  clippingPlanes,
  children,
}: OptionalGLTFProps) {
  const probeEnabled = enabled && isRuntimeGlbProbeEnabled();
  const url = useMemo(() => resolveModelUrl(modelPath), [modelPath]);
  const [status, setStatus] = useState<ProbeStatus>(() =>
    probeEnabled ? (probeCache.get(url) ?? 'idle') : 'missing',
  );

  useEffect(() => {
    if (!probeEnabled) return;
    const cached = probeCache.get(url);
    if (cached && cached !== 'idle') {
      setStatus(cached);
      return;
    }
    let active = true;
    probeGlbAsset(url).then((result) => {
      if (active) setStatus(result);
    });
    return () => {
      active = false;
    };
  }, [url, probeEnabled]);

  if (!probeEnabled || status !== 'available') {
    return <>{children}</>;
  }

  return (
    <GLTFErrorBoundary fallback={<>{children}</>}>
      <Suspense fallback={<>{children}</>}>
        <LoadedGLTF
          url={url}
          position={position}
          rotation={rotation}
          scale={scale}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          clippingPlanes={clippingPlanes}
        />
      </Suspense>
    </GLTFErrorBoundary>
  );
}
