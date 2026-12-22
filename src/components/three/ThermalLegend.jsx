import { IRONBOW_CSS_GRADIENT, tempToUnit } from './shared/thermalPalette';
import { fmt } from '../../utils/format';

/** Overlay legenda skala suhu FLIR Ironbow (pojok kiri bawah kanvas 3D). */
export default function ThermalLegend({ suhuFurnace }) {
  const pctFurnace = tempToUnit(suhuFurnace) * 100;
  const pct600 = tempToUnit(600) * 100;
  const alignRight = pctFurnace > 78;

  return (
    <div className="pointer-events-none w-[272px] rounded-[6px] border border-white/[0.12] bg-[#111827]/85 px-3 pb-2 pt-1.5 text-white shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-orange-300">
          IR Thermography
        </span>
        <span className="num text-[9.5px] font-medium text-slate-300">Emisivitas ε = 0,82</span>
      </div>

      {/* Penanda suhu furnace real-time */}
      <div className="relative mt-1 h-4">
        <span
          className="num absolute top-0 whitespace-nowrap text-[10.5px] font-bold text-yellow-200"
          style={{
            left: `${pctFurnace}%`,
            transform: alignRight ? 'translateX(-100%)' : 'translateX(-50%)',
          }}
        >
          {fmt(suhuFurnace)} °C
        </span>
      </div>

      <div className="relative h-2.5 rounded-sm" style={{ background: IRONBOW_CSS_GRADIENT }}>
        <span
          className="absolute -top-1 bottom-[-4px] w-0.5 bg-white"
          style={{ left: `${pctFurnace}%` }}
        />
      </div>

      <div className="num relative mt-0.5 h-3.5 text-[9.5px] font-medium text-slate-300">
        <span className="absolute left-0">30 °C</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${pct600}%` }}>
          600 °C
        </span>
        <span className="absolute right-0">1.250 °C</span>
      </div>
    </div>
  );
}
