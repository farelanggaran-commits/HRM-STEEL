import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Thermometer,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import PlantScene from '../components/three/PlantScene';
import ThermalLegend from '../components/three/ThermalLegend';
import {
  PARAMETER_RANGES,
  PLANT_ZONES,
  getEnergyBalance,
} from '../data/plantCalculations';
import { fmt } from '../utils/format';

const PAN_X_MIN = PLANT_ZONES[0].xPusat; // -30
const PAN_X_MAX = PLANT_ZONES[PLANT_ZONES.length - 1].xPusat; // +30
const xToT = (x) => (x - PAN_X_MIN) / (PAN_X_MAX - PAN_X_MIN);
const tToX = (t) => PAN_X_MIN + t * (PAN_X_MAX - PAN_X_MIN);

const UNIT_CATEGORIES = ['Semua', 'Pemanasan', 'Pengerolan', 'Pendinginan', 'Pengemasan'];

function buildUnitRows(params, results) {
  const { massa, energi, listrik } = results;
  const Tf = params.suhuFurnace;
  return [
    {
      idx: 0,
      kode: 'CR-101',
      nama: 'Billet Yard & Crane',
      kategori: 'Pemanasan',
      suhu: '30 °C',
      hot: false,
      sub: `${fmt(params.kapasitasTonJam, 0)} t/jam · 150×150 mm`,
    },
    {
      idx: 1,
      kode: 'RF-102',
      nama: 'Reheating Furnace',
      kategori: 'Pemanasan',
      suhu: `${fmt(Tf)} °C`,
      hot: true,
      sub: `${fmt(energi.qFuelGJJam, 1)} GJ/jam · η 60%`,
    },
    {
      idx: 2,
      kode: 'DS-201',
      nama: 'HP Water Descaler',
      kategori: 'Pengerolan',
      suhu: `${fmt(Tf - 60)} °C`,
      hot: true,
      sub: `180 bar · scale ${fmt(massa.millScale)} kg/j`,
    },
    {
      idx: 3,
      kode: 'RM/FM',
      nama: '7-Stand Rolling Mill',
      kategori: 'Pengerolan',
      suhu: `${fmt(Tf - 280)} °C`,
      hot: true,
      sub: `${fmt(params.kecepatanRolling, 1)} m/s · ${fmt(listrik.pRollingKw / 1000, 2)} MW`,
    },
    {
      idx: 4,
      kode: 'CB-301',
      nama: 'Cooling Bed & Shear',
      kategori: 'Pendinginan',
      suhu: '180 °C',
      hot: false,
      sub: `Quench · lepas ${fmt(results.panasDilepas[3].mw, 2)} MW`,
    },
    {
      idx: 5,
      kode: 'BD-303',
      nama: 'Bundling & Gudang HRM',
      kategori: 'Pengemasan',
      suhu: '45 °C',
      hot: false,
      sub: `${fmt(massa.produkTonJam, 1)} t/jam · yield 96%`,
    },
  ];
}

function MiniTooltipSuhu({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] shadow-sm">
      <div className="font-semibold text-slate-800">{d.titik}</div>
      <div className="num font-bold text-orange-600">{fmt(d.suhu)} °C</div>
    </div>
  );
}

function MiniTooltipPanas({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] shadow-sm">
      <div className="font-semibold text-slate-800">{d.area}</div>
      <div className="num font-bold text-orange-600">{fmt(d.mw, 2)} MW</div>
    </div>
  );
}

/**
 * Tab 1 — Dashboard Arsitektur Teknikal (gaya CNR Light Mode):
 * - Sidebar Kiri: daftar Unit Utama + filter kategori (klik untuk fokus 3D atau buka di Alur Proses).
 * - Kanan Atas: KPI strip minimalis + slider kamera oranye tipis + tombol Putar Tur / Kontrol Slider.
 * - Kanan Tengah: Kanvas 3D Full Kompleks putih bersih.
 * - Kanan Bawah: 2 grafik Recharts berdampingan (Suhu sepanjang lini & Panas dilepas).
 */
export default function DashboardPage({
  params,
  results,
  activeStation,
  onStationChange,
  onOpenStationDetail,
  onParamChange,
  onParamReset,
}) {
  const [unitFilter, setUnitFilter] = useState('Semua');
  const [mode, setMode] = useState('overview');
  const [playing, setPlaying] = useState(false);
  const [manualT, setManualT] = useState(0);
  const [tourStation, setTourStation] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [thermalMode, setThermalMode] = useState(false);
  const [showSliders, setShowSliders] = useState(false);
  const [commandToken, setCommandToken] = useState(0);

  const liveTRef = useRef(0);
  const fillRef = useRef(null);
  const thumbRef = useRef(null);
  const inputRef = useRef(null);

  const energy = useMemo(() => getEnergyBalance(results), [results]);
  const units = useMemo(() => buildUnitRows(params, results), [params, results]);
  const filteredUnits = useMemo(
    () => (unitFilter === 'Semua' ? units : units.filter((u) => u.kategori === unitFilter)),
    [units, unitFilter],
  );

  const { massa, energi, listrik, profilSuhu, panasDilepas, totalPanasDilepasMW } = results;
  const maxHeat = Math.max(...panasDilepas.map((d) => d.mw));
  const heatYMax = Math.max(2, Math.ceil((maxHeat * 1.25) / 2) * 2);

  useEffect(() => {
    if (!playing && inputRef.current) {
      inputRef.current.value = String(manualT);
    }
  }, [manualT, playing]);

  // Imperatif update scrubber DOM saat Putar Tur berjalan (0 React re-render per frame)
  const handleProgressFrame = useCallback((val) => {
    liveTRef.current = val;
    const pct = `${(val * 100).toFixed(2)}%`;
    if (fillRef.current) fillRef.current.style.width = pct;
    if (thumbRef.current) thumbRef.current.style.left = pct;
    if (inputRef.current) inputRef.current.value = String(val);
  }, []);

  const handleSelectZone = useCallback(
    (idx) => {
      setPlaying(false);
      onStationChange(idx);
      const z = PLANT_ZONES[idx];
      if (z) {
        const nextT = xToT(z.xPusat);
        liveTRef.current = nextT;
        setManualT(nextT);
        setMode('pan');
        setCommandToken((n) => n + 1);
      }
    },
    [onStationChange],
  );

  const handleScrub = useCallback(
    (value) => {
      liveTRef.current = value;
      setPlaying(false);
      setMode('pan');
      setManualT(value);
      setCommandToken((n) => n + 1);
      const x = tToX(value);
      let best = 0;
      let minD = Infinity;
      PLANT_ZONES.forEach((z, i) => {
        const d = Math.abs(z.xPusat - x);
        if (d < minD) {
          minD = d;
          best = i;
        }
      });
      onStationChange(best);
    },
    [onStationChange],
  );

  const handlePlayToggle = useCallback(() => {
    setPlaying((p) => {
      if (p) {
        setManualT(liveTRef.current);
        return false;
      }
      setMode('pan');
      setCommandToken((n) => n + 1);
      return true;
    });
  }, []);

  const handleReset = useCallback(() => {
    liveTRef.current = 0;
    setPlaying(false);
    setMode('overview');
    setManualT(0);
    setCommandToken((n) => n + 1);
  }, []);

  const handleUserInteract = useCallback(() => {
    setPlaying((was) => {
      if (was) setManualT(liveTRef.current);
      return false;
    });
  }, []);

  const highlightedIdx = playing ? tourStation : activeStation;
  const pct = mode === 'overview' ? 0 : manualT * 100;

  return (
    <div className="flex h-[calc(100vh-56px)] select-none overflow-hidden bg-slate-50">
      {/* ==================== SIDEBAR KIRI: UNIT UTAMA ==================== */}
      <aside className="hidden w-[258px] shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-200 px-3.5 py-3">
          <div className="flex items-center justify-between">
            <span className="eyebrow">Unit Utama</span>
            <span className="num text-[10.5px] font-semibold text-slate-400">6 Zona</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {UNIT_CATEGORIES.map((cat) => {
              const active = unitFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setUnitFilter(cat)}
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Daftar Unit Utama */}
        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {filteredUnits.map((u) => {
            const isActive = u.idx === highlightedIdx && mode !== 'overview';
            return (
              <button
                key={u.kode}
                type="button"
                onClick={() => handleSelectZone(u.idx)}
                className={`group flex w-full items-start justify-between gap-2 border-l-2 px-3.5 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'border-l-orange-600 bg-orange-50/60'
                    : 'border-l-transparent bg-white hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="num text-[10px] font-bold text-slate-400">{u.idx + 1}</span>
                    <span className="num text-xs font-bold text-slate-900">{u.kode}</span>
                  </div>
                  <div className="truncate text-[11.5px] font-medium text-slate-600">{u.nama}</div>
                  <div className="num mt-0.5 truncate text-[10.5px] text-slate-400">{u.sub}</div>
                </div>
                <div className="num shrink-0 text-right">
                  <div className={`text-xs font-bold ${u.hot ? 'text-orange-600' : 'text-slate-700'}`}>
                    {u.suhu}
                  </div>
                  <span className="mt-1 inline-block text-[10px] font-medium text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                    Fokus →
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Shortcut Inspeksi CAD Mendalam ke Tab 2 Alur Proses */}
        <div className="border-t border-slate-200 bg-slate-50/80 p-3">
          <button
            type="button"
            onClick={() => onOpenStationDetail(activeStation)}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:border-orange-300 hover:bg-orange-50/50 hover:text-orange-700"
          >
            <span>Inspeksi CAD · Zona 0{activeStation + 1}</span>
            <ArrowUpRight size={14} className="text-orange-600" />
          </button>
        </div>
      </aside>

      {/* ==================== KOLOM KANAN: KPI + SCRUBBER + 3D + 2 GRAFIK ==================== */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* 1. Strip KPI Utama Ringkas (gaya CNR di atas kanvas 3D) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
          <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-4">
            <div className="border-b-2 border-orange-500 pb-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Produksi Baja Jadi</div>
              <div className="num flex items-baseline gap-1">
                <span className="text-[15px] font-bold text-slate-900">{fmt(massa.produksiTahunan)}</span>
                <span className="text-[10.5px] text-slate-500">t/th</span>
              </div>
              <div className="num text-[10px] text-slate-400">
                {fmt(massa.produkTonJam, 1)} t/jam · {fmt(massa.persenKapasitasDesain, 0)}% desain
              </div>
            </div>

            <div className="border-b-2 border-slate-300 pb-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Billet Masuk</div>
              <div className="num flex items-baseline gap-1">
                <span className="text-[15px] font-bold text-slate-900">{fmt(massa.mIn)}</span>
                <span className="text-[10.5px] text-slate-500">kg/jam</span>
              </div>
              <div className="num text-[10px] text-slate-400">yield baja 96,0% · loss 4,0%</div>
            </div>

            <div className="border-b-2 border-orange-400 pb-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Energi Gas Alam</div>
              <div className="num flex items-baseline gap-1">
                <span className="text-[15px] font-bold text-slate-900">{fmt(energi.qFuelGJJam, 2)}</span>
                <span className="text-[10.5px] text-slate-500">GJ/jam</span>
              </div>
              <div className="num text-[10px] text-slate-400">
                {fmt(energi.gasNm3Jam)} Nm³/j · {fmt(energy.intensitasTermalGJPerTon, 2)} GJ/t
              </div>
            </div>

            <div className="border-b-2 border-blue-500 pb-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Listrik &amp; Kalor</div>
              <div className="num flex items-baseline gap-1">
                <span className="text-[15px] font-bold text-slate-900">{fmt(listrik.pElecMW, 2)}</span>
                <span className="text-[10.5px] text-slate-500">MW</span>
              </div>
              <div className="num text-[10px] text-slate-400">
                {fmt(energy.intensitasListrikKwhPerTon, 1)} kWh/t · Lepas {fmt(totalPanasDilepasMW, 2)} MW
              </div>
            </div>
          </div>

          {/* Tombol Kontrol Slider & Tur Pabrik */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSliders((v) => !v)}
              className={`flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                showSliders
                  ? 'border-orange-500 bg-orange-50 text-orange-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              aria-pressed={showSliders}
            >
              <SlidersHorizontal size={12} />
              <span>Slider</span>
            </button>
            <button
              type="button"
              onClick={handlePlayToggle}
              className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-semibold text-white transition-colors ${
                playing ? 'bg-orange-600 hover:bg-orange-700' : 'bg-slate-900 hover:bg-slate-700'
              }`}
            >
              {playing ? <Pause size={12} /> : <Play size={12} />}
              <span>{playing ? 'Jeda' : 'Tur Pabrik'}</span>
            </button>
          </div>
        </div>

        {/* 2. Bar Scrubber Oranye Tipis di Atas 3D (persis gaya CNR) */}
        <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 py-1.5">
          <div className="relative flex-1 py-1.5">
            <div className="relative h-3">
              <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-slate-200" />
              <div
                ref={fillRef}
                className="absolute left-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-orange-500"
                style={{ width: `${pct}%` }}
              />
              {PLANT_ZONES.map((z, idx) => {
                const zt = xToT(z.xPusat) * 100;
                const activeDot = mode !== 'overview' && idx === highlightedIdx;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => handleSelectZone(idx)}
                    style={{ left: `${zt}%` }}
                    title={`Zona 0${z.id} · ${z.nama}`}
                    className={`absolute top-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform hover:scale-125 ${
                      activeDot ? 'border-orange-600 bg-orange-500' : 'border-orange-400 bg-white'
                    }`}
                  />
                );
              })}
              {mode !== 'overview' && (
                <div
                  ref={thumbRef}
                  className="pointer-events-none absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange-600 shadow"
                  style={{ left: `${pct}%` }}
                />
              )}
              <input
                ref={inputRef}
                type="range"
                min={0}
                max={1}
                step={0.001}
                defaultValue={manualT}
                onChange={(e) => handleScrub(Number(e.target.value))}
                className="scrub-input absolute inset-0 h-full w-full"
                aria-label="Geser kamera sepanjang lini pabrik"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw size={11} />
            Reset
          </button>
        </div>

        {/* 3. Kanvas 3D Utama Full Kompleks (flex-1 min-h-0) */}
        <div className="relative min-h-0 flex-1 bg-[#F8FAFC] select-none">
          {/* Popover 3 Slider Operasi (muncul melayang saat tombol Slider diklik) */}
          {showSliders && (
            <div className="absolute left-1/2 top-2.5 z-30 w-[min(94%,740px)] -translate-x-1/2 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Parameter Operasi Pabrik (Real-time)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onParamReset}
                    className="rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSliders(false)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Tutup panel slider"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-3">
                {Object.keys(PARAMETER_RANGES).map((id) => {
                  const r = PARAMETER_RANGES[id];
                  const val = params[id];
                  const fill = ((val - r.min) / (r.max - r.min)) * 100;
                  return (
                    <div key={id} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <label htmlFor={`dash-${id}`} className="font-medium text-slate-600">
                          {r.label}
                        </label>
                        <span className="num font-semibold text-slate-900">
                          {fmt(val, r.desimal)} <span className="font-normal text-slate-500">{r.unit}</span>
                        </span>
                      </div>
                      <input
                        id={`dash-${id}`}
                        type="range"
                        className="slider"
                        min={r.min}
                        max={r.max}
                        step={r.step}
                        value={val}
                        style={{ '--fill': `${fill}%` }}
                        onChange={(e) => onParamChange(id, Number(e.target.value))}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Toggle Termal IR & Label 3D (pojok kanan atas) */}
          <div className="absolute right-3 top-2.5 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setThermalMode((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-xs backdrop-blur-md transition-colors ${
                thermalMode
                  ? 'border-orange-500 bg-slate-900 text-orange-300 hover:bg-slate-800'
                  : 'border-slate-200 bg-white/80 text-slate-600 hover:bg-orange-50 hover:text-slate-900'
              }`}
              aria-pressed={thermalMode}
            >
              <Thermometer size={13} className={thermalMode ? 'text-orange-400' : 'text-orange-600'} />
              Termal IR
            </button>
            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-xs backdrop-blur-md transition-colors ${
                showLabels
                  ? 'border-orange-200 bg-white/92 text-slate-800 hover:bg-orange-50'
                  : 'border-slate-200 bg-white/80 text-slate-500 hover:text-slate-800'
              }`}
              aria-pressed={showLabels}
            >
              {showLabels ? <Eye size={13} className="text-orange-600" /> : <EyeOff size={13} />}
              Label 3D
            </button>
          </div>

          {thermalMode && <ThermalLegend suhuFurnace={params.suhuFurnace} />}

          <div
            className="absolute inset-0"
            onPointerDown={() => window.getSelection?.()?.removeAllRanges()}
          >
            <PlantScene
              params={params}
              variant="macro"
              mode={mode}
              playing={playing}
              manualProgress={manualT}
              showLabels={showLabels}
              thermalMode={thermalMode}
              activeStationIndex={highlightedIdx}
              onSelectStation={handleSelectZone}
              onProgressFrame={handleProgressFrame}
              onStationReach={setTourStation}
              onTourComplete={handleUserInteract}
              resetToken={commandToken}
              onUserInteract={handleUserInteract}
            />
          </div>
        </div>

        {/* 4. Strip Bawah: 2 Grafik Recharts Berdampingan (persis di bawah 3D seperti CNR) */}
        <div className="grid h-[196px] shrink-0 grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 bg-white md:grid-cols-2 md:divide-x md:divide-y-0">
          {/* Grafik Kiri: Suhu sepanjang lini (°C) */}
          <div className="flex min-w-0 flex-col px-4 py-2.5">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Suhu sepanjang lini (°C)</span>
              <span className="num text-[10.5px] text-slate-400">
                Puncak <b className="text-orange-600">{fmt(params.suhuFurnace)} °C</b>
              </span>
            </div>
            <div className="min-h-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={profilSuhu} margin={{ top: 16, right: 16, left: -14, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashGradSuhu" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F97316" stopOpacity={0.34} />
                      <stop offset="100%" stopColor="#F97316" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#F1F5F9" vertical={false} />
                  <XAxis
                    dataKey="singkat"
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                    padding={{ left: 16, right: 16 }}
                    interval={0}
                  />
                  <YAxis
                    domain={[0, 1400]}
                    ticks={[0, 700, 1400]}
                    tick={{ fontSize: 10, fill: '#94A3B8' }}
                    tickFormatter={(v) => fmt(v)}
                    tickLine={false}
                    axisLine={false}
                    width={46}
                  />
                  <Tooltip content={<MiniTooltipSuhu />} />
                  <Area
                    type="monotone"
                    dataKey="suhu"
                    stroke="#EA580C"
                    strokeWidth={2}
                    fill="url(#dashGradSuhu)"
                    dot={{ r: 3, fill: '#FFFFFF', stroke: '#EA580C', strokeWidth: 1.8 }}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="suhu"
                      position="top"
                      offset={6}
                      formatter={(v) => fmt(v)}
                      style={{ fontSize: 9.5, fill: '#475569', fontWeight: 600 }}
                    />
                  </Area>
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Grafik Kanan: Panas dilepas per unit (MW) */}
          <div className="flex min-w-0 flex-col px-4 py-2.5">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Panas dilepas per unit (MW)</span>
              <span className="num text-[10.5px] text-slate-400">
                Total <b className="text-slate-700">{fmt(totalPanasDilepasMW, 2)} MW</b>
              </span>
            </div>
            <div className="min-h-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={panasDilepas} margin={{ top: 16, right: 12, left: -16, bottom: 0 }} barCategoryGap="30%">
                  <CartesianGrid stroke="#F1F5F9" vertical={false} />
                  <XAxis
                    dataKey="singkat"
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                    interval={0}
                  />
                  <YAxis
                    domain={[0, heatYMax]}
                    tick={{ fontSize: 10, fill: '#94A3B8' }}
                    tickFormatter={(v) => fmt(v, 0)}
                    tickLine={false}
                    axisLine={false}
                    width={42}
                    allowDecimals={false}
                  />
                  <Tooltip content={<MiniTooltipPanas />} cursor={{ fill: '#F8FAFC' }} />
                  <Bar dataKey="mw" fill="#EA580C" radius={[4, 4, 0, 0]} maxBarSize={46} isAnimationActive={false}>
                    <LabelList
                      dataKey="mw"
                      position="top"
                      offset={5}
                      formatter={(v) => fmt(v, 2)}
                      style={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
