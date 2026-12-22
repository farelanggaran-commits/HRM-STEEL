import { memo, useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * 6 Tag Label Zona Utama berbasis Three.js Sprite + CanvasTexture (100% prosedural,
 * ZERO DOM portal -> bebas error React 19 StrictMode unmount & removeChild).
 * Posisi di-stagger rapi agar seluruh label 01–06 tampil penuh tanpa tumpang tindih.
 */
const DPR = 2;
const FONT_STACK = '"Segoe UI", Inter, Arial, Helvetica, sans-serif';

const ZONE_TAGS = [
  { id: 1, kode: '01', nama: 'Billet Yard', pos: [-29.6, 3.6, 5.8] },
  { id: 2, kode: '02', nama: 'Furnace', pos: [-19.0, 6.2, -0.5] },
  { id: 3, kode: '03', nama: 'Descaler', pos: [-10.0, 1.3, 6.8] },
  { id: 4, kode: '04', nama: 'Rolling Mill', pos: [1.0, 1.3, 6.8] },
  { id: 5, kode: '05', nama: 'Cooling Bed', pos: [16.5, 1.3, 7.2] },
  { id: 6, kode: '06', nama: 'Gudang HRM', pos: [32.2, 7.6, 2.2] },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function createZonePillTexture(kode, nama, active) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const h = 23;
  ctx.font = `600 ${11 * DPR}px ${FONT_STACK}`;
  const textW = ctx.measureText(nama).width / DPR;
  ctx.font = `700 ${9.5 * DPR}px ${FONT_STACK}`;
  const badgeW = ctx.measureText(kode).width / DPR + 11;
  const w = Math.ceil(4 + badgeW + 6 + textW + 10) + 2;

  c.width = w * DPR;
  c.height = (h + 2) * DPR;
  ctx.scale(DPR, DPR);

  // Label tag Dark Floating HUD (radius 4px)
  roundRect(ctx, 1, 1, w - 2, h, 4);
  ctx.fillStyle = active ? 'rgba(30, 20, 16, 0.92)' : 'rgba(15, 23, 42, 0.88)';
  ctx.fill();
  ctx.lineWidth = active ? 1.4 : 1;
  ctx.strokeStyle = active ? '#F97316' : 'rgba(255, 255, 255, 0.18)';
  ctx.stroke();

  // Badge nomor zona
  roundRect(ctx, 4.5, 4.5, badgeW, h - 7, 3);
  ctx.fillStyle = active ? '#F97316' : '#1E293B';
  ctx.fill();
  ctx.fillStyle = active ? '#FFFFFF' : '#38BDF8';
  ctx.font = `700 9.5px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(kode, 4.5 + badgeW / 2, 1 + h / 2 + 0.5);

  // Teks nama zona
  ctx.fillStyle = active ? '#FDBA74' : '#F1F5F9';
  ctx.font = `600 11px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText(nama, 4.5 + badgeW + 6, 1 + h / 2 + 0.5);

  return { canvas: c, w, h: h + 2 };
}

function ZoneSpritePill({ tag, idx, active, onSelect }) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);

  const { texture, w, h } = useMemo(() => {
    const { canvas, w: cw, h: ch } = createZonePillTexture(tag.kode, tag.nama, active);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { texture: tex, w: cw, h: ch };
  }, [tag.kode, tag.nama, active]);

  useEffect(() => () => texture.dispose(), [texture]);

  const p11 = 1 / Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 42) / 2));
  const mobileScale = size.width < 768 ? 0.72 : 1;
  const k = (2 / (p11 * Math.max(1, size.height))) * mobileScale;

  return (
    <sprite
      position={tag.pos}
      scale={[w * k, h * k, 1]}
      renderOrder={25}
      onClick={
        onSelect
          ? (e) => {
              e.stopPropagation();
              onSelect(idx);
            }
          : undefined
      }
      onPointerOver={
        onSelect
          ? () => {
              document.body.style.cursor = 'pointer';
            }
          : undefined
      }
      onPointerOut={
        onSelect
          ? () => {
              document.body.style.cursor = 'auto';
            }
          : undefined
      }
    >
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

function ZoneLabels3D({ visible = true, activeStationIndex = -1, onSelectStation }) {
  useEffect(
    () => () => {
      document.body.style.cursor = 'auto';
    },
    [],
  );

  if (!visible) return null;
  return (
    <group>
      {ZONE_TAGS.map((tag, idx) => (
        <ZoneSpritePill
          key={tag.id}
          tag={tag}
          idx={idx}
          active={idx === activeStationIndex}
          onSelect={onSelectStation}
        />
      ))}
    </group>
  );
}

export default memo(ZoneLabels3D);
