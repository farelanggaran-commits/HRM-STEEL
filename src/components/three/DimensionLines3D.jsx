import { memo, useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';

/**
 * DimensionLines3D — garis dimensi arsitektur CAD & label ukuran (mm / m)
 * berbasis Three.js Sprite (tanpa DOM portal <Html> -> nol React unmount error).
 */
const DPR = 3;
const FONT_STACK = '"Segoe UI", Inter, Arial, Helvetica, sans-serif';

const STATION_DIMS = [
  // 01 Billet Yard
  [
    { a: [-34, 0.25, 6.2], b: [-26, 0.25, 6.2], label: '8,0 m (Yard)', mid: [-30, 0.65, 6.2] },
    { a: [-34.2, 0.25, -4.8], b: [-34.2, 0.25, 4.8], label: '9,6 m', mid: [-34.7, 0.65, 0] },
    { a: [-30.2, 0.3, 4.8], b: [-30.2, 1.65, 4.8], label: 'Billet 150×150 mm', mid: [-30.2, 2.0, 4.8] },
  ],
  // 02 Reheating Furnace
  [
    { a: [-23.5, 0.25, 3.8], b: [-14.5, 0.25, 3.8], label: '18,0 m (skala 9 m)', mid: [-19, 0.65, 3.8] },
    { a: [-14.2, 0.25, 3.2], b: [-14.2, 4.3, 3.2], label: 'T = 4,3 m', mid: [-13.8, 2.3, 3.6] },
    { a: [-23.5, 4.4, -3.0], b: [-23.5, 4.4, 3.0], label: 'L = 7,2 m', mid: [-23.8, 4.8, 0] },
  ],
  // 03 Descaler
  [
    { a: [-11.5, 0.25, 2.2], b: [-8.5, 0.25, 2.2], label: '3,0 m · 180 bar', mid: [-10, 0.65, 2.2] },
    { a: [-8.2, 0.25, 1.6], b: [-8.2, 2.75, 1.6], label: 'T = 2,6 m', mid: [-7.8, 1.5, 1.8] },
  ],
  // 04 Rolling Mill
  [
    { a: [-5.6, 0.25, 2.2], b: [7.4, 0.25, 2.2], label: '14,0 m · 7 Stand', mid: [0.9, 0.65, 2.2] },
    { a: [-5.7, 0.25, 1.2], b: [-5.7, 3.65, 1.2], label: 'T = 3,4 m', mid: [-6.2, 2.0, 1.4] },
    { a: [1.0, 0.25, -5.8], b: [1.0, 0.25, 1.4], label: 'Motor Z = −5 m', mid: [1.0, 0.7, -2.5] },
  ],
  // 05 Cooling Bed
  [
    { a: [10.8, 0.25, 5.1], b: [21.6, 0.25, 5.1], label: '48,0 m (skala 10,8 m)', mid: [16.2, 0.65, 5.1] },
    { a: [22.0, 0.25, 0.85], b: [22.0, 0.25, 4.6], label: 'L = 12,0 m', mid: [22.6, 0.65, 2.7] },
  ],
  // 06 Bundling & Warehouse
  [
    { a: [28.5, 0.25, 6.6], b: [36.0, 0.25, 6.6], label: 'Gudang 7,5 × 12,0 m', mid: [32.25, 0.65, 6.6] },
    { a: [28.3, 0.25, 6.2], b: [28.3, 6.6, 6.2], label: 'T = 6,6 m', mid: [27.7, 3.5, 6.4] },
  ],
];

function DimTagSprite({ position, text }) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);

  const { texture, w, h } = useMemo(() => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const ch = 19;
    ctx.font = `700 ${10 * DPR}px ${FONT_STACK}`;
    const cw = Math.ceil(ctx.measureText(text).width / DPR + 14);
    c.width = cw * DPR;
    c.height = ch * DPR;
    ctx.scale(DPR, DPR);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, cw - 1, ch - 1, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F1F5F9';
    ctx.font = `700 10px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, cw / 2, ch / 2 + 0.5);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { texture: tex, w: cw, h: ch };
  }, [text]);

  useEffect(() => () => texture.dispose(), [texture]);

  const p11 = 1 / Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 42) / 2));
  const k = 2 / (p11 * Math.max(1, size.height));

  return (
    <sprite position={position} scale={[w * k, h * k, 1]} renderOrder={26}>
      <spriteMaterial
        map={texture}
        sizeAttenuation={false}
        depthTest={false}
        depthWrite={false}
        transparent
        toneMapped={false}
      />
    </sprite>
  );
}

function DimensionLines3D({ visible = false, activeStationIndex = 0 }) {
  if (!visible) return null;
  const dims = STATION_DIMS[activeStationIndex] ?? STATION_DIMS[0];

  return (
    <group userData={{ noBatch: true, thermalPreserve: true }}>
      {dims.map((d, i) => (
        <group key={`${activeStationIndex}-${i}`}>
          <Line points={[d.a, d.b]} color="#38BDF8" lineWidth={1.5} dashed dashSize={0.28} gapSize={0.14} />
          <mesh position={d.a}>
            <sphereGeometry args={[0.09, 8, 8]} />
            <meshBasicMaterial color="#F97316" />
          </mesh>
          <mesh position={d.b}>
            <sphereGeometry args={[0.09, 8, 8]} />
            <meshBasicMaterial color="#F97316" />
          </mesh>
          <DimTagSprite position={d.mid} text={d.label} />
        </group>
      ))}
    </group>
  );
}

export default memo(DimensionLines3D);
