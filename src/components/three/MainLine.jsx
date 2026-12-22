import { memo, useMemo } from 'react';
import { BatchedRollerTables, Instanced, Pipe } from './shared/primitives';
import { BASE_SLAB_Y, C, PLINTH_Y, lineSegments } from './shared/layout';

/** Roller table jalur produksi utama (Z = 0) digabung ke 1 BatchedRollerTables (2 buffer upload, ~8 draw call). */
function MainLineBase({ kecepatan = 12 }) {
  const segments = useMemo(
    () =>
      lineSegments(-34, 22).map(([a, b]) => {
        const xm = (a + b) / 2;
        let baseAngular = 1.6;
        if (xm < -23.5) baseAngular = 1.5;
        else if (xm < -5.5) baseAngular = 2.0;
        else if (xm < 1.0) baseAngular = 3.2;
        else if (xm < 8.4) baseAngular = 5.4;
        else baseAngular = 3.8;

        return {
          from: a,
          to: b,
          width: b - a < 1.5 ? 0.84 : 1.3,
          pitch: b - a < 1.5 ? 0.4 : 0.5,
          baseAngular,
        };
      }),
    [],
  );

  return <BatchedRollerTables segments={segments} speedScale={kecepatan / 12} />;
}
export const MainLine = memo(MainLineBase);

/**
 * Jaringan air pendingin (biru utilitas #2563EB) ber-flange:
 * cooling tower → tangki descaler & quench, serta pipa balik dari area rolling mill.
 * - Sleeper pipa dingin (Z = -7.08) berpijak tepat di BASE_SLAB_Y = 0.12 (bebas benturan tepi Plinth Tier 2 Z = -6.80).
 * - Stanchion pipa balik hangat (Z = -6.50) berpijak tepat di PLINTH_Y = 0.22 (di atas dek Tier 2).
 */
function UtilityNetworkBase() {
  const { coldSleepers, warmStanchions } = useMemo(() => {
    const cold = [];
    const warm = [];
    for (let x = -7; x <= 14; x += 3) {
      // Top sleeper Y = 0.12 + 0.26 = 0.38 = tepat menyentuh sisi bawah pipa suplai (0.52 - 0.14)
      cold.push({ position: [x, BASE_SLAB_Y + 0.13, -7.12] });
      // Top stanchion Y = 0.22 + 0.58 = 0.80 = tepat menyentuh sisi bawah pipa balik (0.92 - 0.12)
      if (x >= -5) {
        warm.push({ position: [x, PLINTH_Y + 0.29, -6.5] });
      }
    }
    return { coldSleepers: cold, warmStanchions: warm };
  }, []);

  return (
    <group>
      {/* Suplai air dingin ber-flange */}
      <Pipe
        points={[
          [14, 0.52, -7.55],
          [14, 0.52, -7.0],
          [-7.6, 0.52, -7.0],
          [-7.6, 0.52, -8.4],
          [-8.8, 0.52, -8.4],
        ]}
        radius={0.14}
        color={C.water}
        flanges
      />
      {/* Pipa balik (air hangat) ber-flange */}
      <Pipe
        points={[
          [-5.6, 0.92, -6.5],
          [15.6, 0.92, -6.5],
          [15.6, 0.92, -7.55],
        ]}
        radius={0.12}
        color={C.waterDark}
        flanges
      />
      {/* Riser ke kelompok stand */}
      {[-3, 4.4].map((x) => (
        <Pipe
          key={x}
          points={[
            [x, 0.92, -6.5],
            [x, 2.25, -6.5],
            [x, 2.25, -6.1],
          ]}
          radius={0.075}
          color={C.waterDark}
          flanges
        />
      ))}
      {/* Sleeper penyangga pipa suplai (Z = -7.12, tepi depan -6.86 < -6.80, bebas tabrakan plinth) */}
      <Instanced items={coldSleepers} castShadow={false}>
        <boxGeometry args={[0.24, 0.26, 0.52]} />
        <meshStandardMaterial color={C.concrete} metalness={0.0} roughness={0.92} />
      </Instanced>
      {/* Tiang stanchion penyangga pipa balik (Z = -6.50, berpijak tepat di PLINTH_Y = 0.22) */}
      <Instanced items={warmStanchions} castShadow={false}>
        <boxGeometry args={[0.14, 0.58, 0.24]} />
        <meshStandardMaterial color={C.slate600} metalness={0.55} roughness={0.48} />
      </Instanced>
    </group>
  );
}
export const UtilityNetwork = memo(UtilityNetworkBase);
