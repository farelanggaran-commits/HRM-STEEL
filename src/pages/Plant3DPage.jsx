import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Gauge,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Tag,
  Thermometer,
  Video,
  X,
  Zap,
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
  CAMERA_PRESETS,
  DESCALER_CAMERA_POSE,
  EQUIPMENT_SPECS,
  PARAMETER_RANGES,
  PLANT_ZONES,
  ZONE_SPECS,
} from '../data/engineeringSpecs';
import { SPEED_OPTIONS, useSimulationTelemetry } from '../simulation/simulationStore';
import { fmt } from '../utils/format';

const PAN_X_MIN = PLANT_ZONES[0].xPusat;
const PAN_X_MAX = PLANT_ZONES[PLANT_ZONES.length - 1].xPusat;
const xToPct = (x) => ((x - PAN_X_MIN) / (PAN_X_MAX - PAN_X_MIN)) * 100;

const UNIT_CATEGORIES = ['Semua', 'Pemanasan', 'Pengerolan', 'Pendinginan', 'Pengemasan'];

function getActiveZoneTempRange(stationIndex, suhuFurnace) {
  switch (stationIndex) {
    case 0:
      return '30 °C';
    case 1:
      return `30 → ${fmt(suhuFurnace)} °C`;
    case 2:
      return `${fmt(suhuFurnace)} → ${fmt(suhuFurnace - 60)} °C`;
    case 3:
      return `${fmt(suhuFurnace - 60)} → ${fmt(suhuFurnace - 280)} °C`;
    case 4:
      return `${fmt(suhuFurnace - 280)} → 180 °C`;
    case 5:
      return '180 → 45 °C';
    default:
      return `${fmt(suhuFurnace)} °C`;
  }
}

function buildUnitRows(params, metrics) {
  const { massa, energi, listrik, panasDilepas } = metrics;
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
      sub: `${fmt(energi.qFuelGjJam, 1)} GJ/jam · η 60%`,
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
      sub: `Quench · lepas ${fmt(panasDilepas[3].mw, 2)} MW`,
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
    <div className="rounded-[4px] border border-white/[0.12] bg-[#0F172A]/95 px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur-md">
      <div className="font-semibold text-[#F8FAFC]">{d.titik}</div>
      <div className="num font-bold text-[#F97316]">{fmt(d.suhu)} °C</div>
    </div>
  );
}

function MiniTooltipPanas({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-[4px] border border-white/[0.12] bg-[#0F172A]/95 px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur-md">
      <div className="font-semibold text-[#F8FAFC]">{d.area}</div>
      <div className="num font-bold text-[#F97316]">{fmt(d.mw, 2)} MW</div>
      {d.persenBasis && <div className="num text-[10px] text-[#94A3B8]">{d.persenBasis}</div>}
    </div>
  );
}

/** Subkomponen terisolasi agar update telemetri 6,25 Hz tidak memicu re-render PlantScene maupun Recharts. */
const LiveSimTopRight = memo(function LiveSimTopRight({
  params,
  metrics,
  selectedStationIdx,
  onOpenStationDetail,
}) {
  const liveTelemetry = useSimulationTelemetry(params, metrics);
  const targetDetailStation = Math.max(
    0,
    selectedStationIdx >= 0 ? selectedStationIdx : liveTelemetry.stationIndex,
  );

  return (
    <div className="hidden flex-wrap items-center gap-2 text-[11px] md:flex">
      <div
        className="num hidden items-center gap-1.5 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2.5 py-1 text-[#94A3B8] md:flex"
        title={`Suhu billet sesaat di ${liveTelemetry.zoneKode} (${liveTelemetry.stageSubLabel || liveTelemetry.zoneName}): ${fmt(liveTelemetry.tempC)} °C · Target keluar Furnace: ${fmt(params.suhuFurnace)} °C`}
      >
        <MapPin size={11} className="text-[#F97316]" />
        <span className="font-semibold text-[#F8FAFC]">
          Billet {liveTelemetry.zoneKode} · {liveTelemetry.stageSubLabel || liveTelemetry.zoneName}
        </span>
        <span className="text-white/15">|</span>
        <span className="font-semibold text-[#F97316]">{fmt(liveTelemetry.tempC)} °C</span>
        <span className="text-white/15">|</span>
        <span className="text-[#38BDF8]">{fmt(params.kapasitasTonJam, 0)} t/jam</span>
      </div>
      <button
        type="button"
        onClick={() => onOpenStationDetail?.(targetDetailStation)}
        className="flex h-7 items-center gap-1 rounded-[4px] border border-white/[0.1] bg-[#1E293B]/75 px-2.5 text-[11px] font-medium text-[#F1F5F9] transition-colors hover:border-[#F97316]/60 hover:bg-[#F97316]/15 hover:text-[#FDBA74]"
      >
        <span>Inspeksi CAD · Zona 0{targetDetailStation + 1}</span>
        <ArrowUpRight size={12} className="text-[#F97316]" />
      </button>
    </div>
  );
});

/** HUD Telemetri Lini kiri atas terisolasi agar re-render 160 ms tidak menyentuh kanvas WebGL. */
const TelemetryHudPanel = memo(function TelemetryHudPanel({
  params,
  metrics,
  hudCollapsed,
  onToggleCollapse,
  onParamChange,
}) {
  const liveTelemetry = useSimulationTelemetry(params, metrics);
  const speedDigits = liveTelemetry.lineSpeedMs < 1 ? 2 : 1;
  const progressPct = Math.round(liveTelemetry.billetProgress * 100);
  const { massa, energi } = metrics;

  return (
    <aside
      className={`cad-floating absolute left-2.5 top-2.5 z-20 select-none text-[#F1F5F9] md:left-3 md:top-[58px] md:w-[278px] md:max-w-[calc(100%-24px)] ${
        hudCollapsed
          ? 'w-auto max-w-[calc(100%-20px)]'
          : 'w-[272px] max-w-[calc(100%-20px)] max-h-[calc(100%-68px)] overflow-y-auto md:max-h-[calc(100%-128px)] md:overflow-y-auto'
      }`}
    >
      {/* Mobile (< 768px) saat terlipat: 1 baris tipis agar tidak memakan tinggi viewport 3D */}
      {hudCollapsed && (
        <div className="flex items-center gap-1.5 px-2 py-1 text-[10.5px] md:hidden">
          <SlidersHorizontal size={11} className="shrink-0 text-[#F97316]" />
          <span className="num whitespace-nowrap font-semibold text-[#F97316]">
            {fmt(liveTelemetry.tempC, 0)} °C
          </span>
          <span className="text-white/15">|</span>
          <span className="num whitespace-nowrap font-medium text-[#F8FAFC]">
            {fmt(liveTelemetry.lineSpeedMs, speedDigits)} m/s
          </span>
          <span className="text-white/15">|</span>
          <span className="num whitespace-nowrap font-medium text-[#38BDF8]">
            {liveTelemetry.zoneKode}
          </span>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-white/[0.1] bg-[#1E293B]/80 text-[#94A3B8] hover:bg-[#334155] hover:text-[#F8FAFC]"
            title="Tampilkan panel Telemetri Lini"
            aria-expanded={false}
          >
            <ChevronDown size={11} />
          </button>
        </div>
      )}

      {/* Header HUD (selalu tampil di desktop >= 768px, atau di mobile saat dibuka) */}
      <div
        className={`items-center justify-between border-b border-white/[0.08] px-3 py-2 ${
          hudCollapsed ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal size={13} className="text-[#F97316]" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F8FAFC]">
            Telemetri Lini
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex h-5 w-5 items-center justify-center rounded-[4px] border border-white/[0.1] bg-[#1E293B]/80 text-[#94A3B8] hover:bg-[#334155] hover:text-[#F8FAFC]"
          title={hudCollapsed ? 'Tampilkan panel Telemetri Lini' : 'Lipat panel Telemetri Lini'}
          aria-expanded={!hudCollapsed}
        >
          {hudCollapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </button>
      </div>

      {hudCollapsed ? (
        <div className="hidden items-center justify-between gap-1.5 px-3 py-1.5 text-[11px] md:flex">
          <span className="num whitespace-nowrap font-semibold text-[#F97316]">
            {fmt(liveTelemetry.tempC, 0)} °C
          </span>
          <span className="text-white/15">|</span>
          <span className="num whitespace-nowrap font-medium text-[#F8FAFC]">
            {fmt(liveTelemetry.lineSpeedMs, speedDigits)} m/s
          </span>
          <span className="text-white/15">|</span>
          <span className="num whitespace-nowrap font-medium text-[#38BDF8]">
            {liveTelemetry.zoneKode}
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 p-3">
          {/* Grid 4 Telemetri Inti (skala & format presisi, bebas pemotongan digit) */}
          <div className="grid grid-cols-2 gap-1.5">
            <div
              className="min-w-0 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2 py-1.5"
              title={`Suhu billet sesaat saat melintas ${liveTelemetry.zoneKode} (${liveTelemetry.stageSubLabel || liveTelemetry.zoneName}) · Setpoint keluar Furnace: ${fmt(params.suhuFurnace)} °C`}
            >
              <div className="flex items-center gap-1 text-[10px] text-[#94A3B8]">
                <Thermometer size={10} className="shrink-0 text-[#F97316]" />
                <span className="truncate">Suhu Billet</span>
              </div>
              <div className="num mt-0.5 whitespace-nowrap text-[13.5px] font-semibold text-[#F97316]">
                {fmt(liveTelemetry.tempC, 0)}{' '}
                <span className="text-[10px] font-normal text-[#94A3B8]">°C</span>
              </div>
            </div>

            <div className="min-w-0 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2 py-1.5">
              <div className="flex items-center gap-1 text-[10px] text-[#94A3B8]">
                <Gauge size={10} className="shrink-0 text-[#38BDF8]" />
                <span className="truncate">Kecepatan Jalur</span>
              </div>
              <div className="num mt-0.5 whitespace-nowrap text-[13.5px] font-semibold text-[#F8FAFC]">
                {fmt(liveTelemetry.lineSpeedMs, speedDigits)}{' '}
                <span className="text-[10px] font-normal text-[#94A3B8]">m/s</span>
              </div>
            </div>

            <div
              className="min-w-0 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2 py-1.5"
              title={`Beban listrik zona aktif: ${fmt(liveTelemetry.activePowerMw, 2)} MW · Listrik total pabrik: ${fmt(liveTelemetry.totalPowerMw, 2)} MW`}
            >
              <div className="flex items-center gap-1 text-[10px] text-[#94A3B8]">
                <Zap size={10} className="shrink-0 text-[#38BDF8]" />
                <span className="truncate">Daya Zona</span>
              </div>
              <div className="num mt-0.5 whitespace-nowrap text-[13.5px] font-semibold text-[#F8FAFC]">
                {fmt(liveTelemetry.activePowerMw, 2)}{' '}
                <span className="text-[10px] font-normal text-[#94A3B8]">MW</span>
              </div>
            </div>

            <div
              className="min-w-0 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2 py-1.5"
              title={`Q_fuel = Q_steel / 0,60 = ${fmt(energi.qFuelMw, 2)} MW (${fmt(energi.qFuelGjJam, 2)} GJ/jam) = Total Panas Dilepas ${fmt(energi.totalPanasDilepasMw, 2)} MW`}
            >
              <div className="flex items-center gap-1 text-[10px] text-[#94A3B8]">
                <Flame size={10} className="shrink-0 text-[#F97316]" />
                <span className="truncate">Input Termal</span>
              </div>
              <div className="num mt-0.5 whitespace-nowrap text-[13.5px] font-semibold text-[#F8FAFC]">
                {fmt(energi.qFuelMw, 2)}{' '}
                <span className="text-[10px] font-normal text-[#94A3B8]">MW</span>
              </div>
            </div>
          </div>

          {/* Status Zona Aktif & Progres Billet Sepanjang Lini */}
          <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/55 px-2 py-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex shrink-0 items-center gap-1 text-[#94A3B8]">
                <MapPin size={11} className="text-[#F97316]" />
                Zona Aktif
              </span>
              <span className="num truncate font-semibold text-[#F8FAFC]">
                {liveTelemetry.zoneKode} · {liveTelemetry.zoneName}
                {liveTelemetry.stageSubLabel ? ` (${liveTelemetry.stageSubLabel})` : ''}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-[3px] flex-1 overflow-hidden rounded-[2px] bg-white/10">
                <div
                  className="h-full w-full origin-left bg-[#F97316] transition-transform duration-200 ease-linear"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressPct / 100))})` }}
                />
              </div>
              <span className="num text-[9.5px] text-[#94A3B8]">{progressPct}%</span>
            </div>
          </div>

          {/* 3 Slider Kontrol Parameter Operasi */}
          <div className="flex flex-col gap-2 border-t border-white/[0.08] pt-2">
            {(['kapasitasTonJam', 'suhuFurnace', 'kecepatanRolling']).map((key) => {
              const cfg = PARAMETER_RANGES[key];
              const val = params[key];
              const pct = ((val - cfg.min) / (cfg.max - cfg.min)) * 100;
              return (
                <div key={key} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#94A3B8]">{cfg.label}</span>
                    <span className="num whitespace-nowrap font-semibold text-[#F8FAFC]">
                      {fmt(val, cfg.desimal)}{' '}
                      <span className="font-normal text-[#94A3B8]">{cfg.unit}</span>
                    </span>
                  </div>
                  <input
                    type="range"
                    min={cfg.min}
                    max={cfg.max}
                    step={cfg.step}
                    value={val}
                    onChange={(e) => onParamChange(key, Number(e.target.value))}
                    className="slider"
                    style={{ '--fill': `${pct}%` }}
                    aria-label={cfg.label}
                  />
                </div>
              );
            })}
          </div>

          {/* Ringkasan Terpisah: Output Yield & Listrik Total */}
          <div className="flex flex-col gap-1 border-t border-white/[0.08] pt-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Output Yield</span>
              <span className="num whitespace-nowrap font-semibold text-[#F8FAFC]">
                {fmt(massa.produkTonJam, 1)} t/j
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Listrik Total</span>
              <span className="num whitespace-nowrap font-semibold text-[#38BDF8]">
                {fmt(liveTelemetry.totalPowerMw, 2)} MW
              </span>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
});

/** Garis alur proses bertitik oranye (terisolasi agar hanya strip ini yang mengikuti progres billet). */
const ProcessFlowStrip = memo(function ProcessFlowStrip({
  params,
  metrics,
  selectedStationIdx,
  onSelectStation,
  onNavigateTab,
}) {
  const liveTelemetry = useSimulationTelemetry(params, metrics);
  const progressPct = Math.round(liveTelemetry.billetProgress * 100);
  const highlightedZoneIdx =
    selectedStationIdx >= 0 ? selectedStationIdx : liveTelemetry.stationIndex;
  const lineFillPct =
    selectedStationIdx >= 0
      ? xToPct(PLANT_ZONES[selectedStationIdx]?.xPusat ?? PAN_X_MIN)
      : progressPct;

  return (
    <div className="cad-panel overflow-hidden px-4 py-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F8FAFC]">
            Garis Alur Proses Lini (Z1 → Z6)
          </span>
          <span className="text-[11px] text-[#94A3B8]">
            Klik titik oranye zona untuk memfokuskan kamera 3D
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('alur')}
          className="flex items-center gap-1 rounded-[4px] border border-white/[0.1] bg-[#1E293B]/75 px-2.5 py-0.5 text-[11px] font-medium text-[#F1F5F9] transition-colors hover:border-[#F97316]/60 hover:text-[#FDBA74]"
        >
          <span>Buka Studio Alur Proses</span>
          <ArrowUpRight size={12} className="text-[#F97316]" />
        </button>
      </div>

      <div className="relative px-3 pt-2 pb-7">
        <div className="relative h-3">
          <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-white/10" />
          <div
            className="absolute left-0 top-1/2 h-[2px] w-full origin-left -translate-y-1/2 rounded-full bg-[#F97316] transition-transform duration-200"
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, lineFillPct / 100))})` }}
          />
          {PLANT_ZONES.map((z, idx) => {
            const leftPct = xToPct(z.xPusat);
            const isActive = idx === highlightedZoneIdx;
            return (
              <button
                key={z.id}
                type="button"
                onClick={() => onSelectStation(idx)}
                style={{ left: `${leftPct}%` }}
                title={`${z.kode} · ${z.nama}`}
                className="group absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 focus:outline-none"
              >
                <span
                  className={`block h-3.5 w-3.5 rounded-full border-2 transition-transform group-hover:scale-125 ${
                    isActive
                      ? 'border-[#F97316] bg-[#F97316] ring-4 ring-[#F97316]/25'
                      : 'border-[#F97316] bg-[#0B0F19]'
                  }`}
                />
                <span
                  className={`pointer-events-none absolute top-5 whitespace-nowrap text-[10.5px] ${
                    idx === 0
                      ? 'left-0'
                      : idx === PLANT_ZONES.length - 1
                        ? 'right-0'
                        : 'left-1/2 -translate-x-1/2'
                  } ${
                    isActive ? 'font-semibold text-[#F97316]' : 'font-medium text-[#94A3B8]'
                  }`}
                >
                  <span className="num">{z.kode}</span>{' '}
                  <span className="hidden sm:inline">{z.nama}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});

/** Grafik Recharts & kartu KPI di-memo agar nol re-render selama animasi 3D berjalan. */
const Plant3DChartsGrid = memo(function Plant3DChartsGrid({ params, metrics }) {
  const { energi, profilSuhu, panasDilepas } = metrics;
  const maxHeat = Math.max(...panasDilepas.map((d) => d.mw));
  const heatYMax = Math.max(2, Math.ceil((maxHeat * 1.25) / 2) * 2);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {/* Grafik Kiri: Suhu sepanjang lini (°C) */}
      <div className="cad-panel flex h-[236px] min-w-0 flex-col px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-[#F8FAFC]">
            Suhu sepanjang lini (°C)
          </span>
          <span className="num text-[11px] text-[#94A3B8]">
            Puncak <b className="text-[#F97316]">{fmt(params.suhuFurnace)} °C</b>
          </span>
        </div>
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={profilSuhu} margin={{ top: 18, right: 18, left: -12, bottom: 2 }}>
              <defs>
                <linearGradient id="plant3dGradSuhu" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F97316" stopOpacity={0.38} />
                  <stop offset="100%" stopColor="#F97316" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.07)" vertical={false} />
              <XAxis
                dataKey="singkat"
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                padding={{ left: 16, right: 16 }}
                interval={0}
              />
              <YAxis
                domain={[0, 1400]}
                ticks={[0, 700, 1400]}
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickFormatter={(v) => fmt(v)}
                tickLine={false}
                axisLine={false}
                width={46}
              />
              <Tooltip content={<MiniTooltipSuhu />} />
              <Area
                type="monotone"
                dataKey="suhu"
                stroke="#F97316"
                strokeWidth={2}
                fill="url(#plant3dGradSuhu)"
                dot={{ r: 3.2, fill: '#0B0F19', stroke: '#F97316', strokeWidth: 1.8 }}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="suhu"
                  position="top"
                  offset={6}
                  formatter={(v) => fmt(v)}
                  style={{ fontSize: 10, fill: '#E2E8F0', fontWeight: 600 }}
                />
              </Area>
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Grafik Kanan: Panas dilepas per unit (MW) */}
      <div className="cad-panel flex h-[236px] min-w-0 flex-col px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-[#F8FAFC]">
            Panas dilepas per unit (MW)
          </span>
          <span className="num text-[11px] text-[#94A3B8]">
            Total <b className="text-[#F8FAFC]">{fmt(energi.totalPanasDilepasMw, 2)} MW</b>
          </span>
        </div>
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={panasDilepas}
              margin={{ top: 18, right: 12, left: -14, bottom: 2 }}
              barCategoryGap="28%"
            >
              <CartesianGrid stroke="rgba(255,255,255,0.07)" vertical={false} />
              <XAxis
                dataKey="singkat"
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                interval={0}
              />
              <YAxis
                domain={[0, heatYMax]}
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickFormatter={(v) => fmt(v, 0)}
                tickLine={false}
                axisLine={false}
                width={42}
                allowDecimals={false}
              />
              <Tooltip content={<MiniTooltipPanas />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Bar
                dataKey="mw"
                fill="#F97316"
                radius={[4, 4, 0, 0]}
                maxBarSize={48}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="mw"
                  position="top"
                  offset={5}
                  formatter={(v) => fmt(v, 2)}
                  style={{ fontSize: 10.5, fill: '#E2E8F0', fontWeight: 600 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="num mt-1 border-t border-white/[0.08] pt-1 text-[10px] text-[#94A3B8]">
          Total lepas = Input Termal Q_fuel ({fmt(energi.qFuelMw, 2)} MW) · Q_cool bersih = 0,70·Q_steel − Q_prod ({fmt(energi.qProdukMw, 2)} MW) ={' '}
          <b className="text-[#38BDF8]">{fmt(energi.qCoolMw, 2)} MW</b>
        </div>
      </div>
    </div>
  );
});

export default function Plant3DPage({
  params,
  metrics,
  isRunning,
  speedMultiplier = 1,
  onSpeedChange,
  onToggleRun,
  onResetAll,
  cameraResetToken,
  onParamChange,
  onNavigateTab,
  onOpenStationDetail,
}) {
  const [activePresetId, setActivePresetId] = useState('overview');
  const [selectedStationIdx, setSelectedStationIdx] = useState(-1);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  // Default terlipat hanya di mobile (< 768px) agar viewport 3D lega; desktop tetap terbuka penuh
  const [hudCollapsed, setHudCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [unitFilter, setUnitFilter] = useState('Semua');
  const [localResetToken, setLocalResetToken] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);
  const cameraBarRef = useRef(null);
  const [camFade, setCamFade] = useState({ left: false, right: false });

  const updateCameraBarFade = useCallback(() => {
    const el = cameraBarRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setCamFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    updateCameraBarFade();
    window.addEventListener('resize', updateCameraBarFade);
    window.addEventListener('orientationchange', updateCameraBarFade);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && cameraBarRef.current) {
      ro = new ResizeObserver(updateCameraBarFade);
      ro.observe(cameraBarRef.current);
    }
    return () => {
      window.removeEventListener('resize', updateCameraBarFade);
      window.removeEventListener('orientationchange', updateCameraBarFade);
      ro?.disconnect();
    };
  }, [updateCameraBarFade]);

  // Fallback pengaman agar grafik bawah & indikator siap selalu muncul meski tab background
  useEffect(() => {
    if (sceneReady) return undefined;
    const id = setTimeout(() => setSceneReady(true), 1200);
    return () => clearTimeout(id);
  }, [sceneReady]);

  const handleSceneReady = useCallback(() => setSceneReady(true), []);

  // Mode tampilan CAD
  const [cutaway, setCutaway] = useState(false);
  const [localCutaway, setLocalCutaway] = useState({ furnace: false, rollingMill: false });
  const [thermalMode, setThermalMode] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showDimensions, setShowDimensions] = useState(false);

  // Reset global mengembalikan preset kamera ke Overview
  useEffect(() => {
    if (cameraResetToken <= 0) return;
    setActivePresetId('overview');
    setSelectedStationIdx(-1);
    setInspectorOpen(false);
    setLocalCutaway({ furnace: false, rollingMill: false });
  }, [cameraResetToken]);

  const combinedResetToken = cameraResetToken + localResetToken;

  const activePose = useMemo(() => {
    if (selectedStationIdx === 2) return DESCALER_CAMERA_POSE;
    const found = CAMERA_PRESETS.find((p) => p.id === activePresetId);
    return found ?? CAMERA_PRESETS[0];
  }, [activePresetId, selectedStationIdx]);

  const cameraMode = activePose.stationIndex === -1 ? 'overview' : 'closeup';
  const customPose = useMemo(
    () => (cameraMode === 'closeup' ? { position: activePose.position, target: activePose.target } : null),
    [cameraMode, activePose.position, activePose.target],
  );
  const handleToggleHudCollapse = useCallback(() => setHudCollapsed((v) => !v), []);

  const handleSelectPreset = useCallback((preset) => {
    setActivePresetId(preset.id);
    setSelectedStationIdx(preset.stationIndex);
    setLocalResetToken((n) => n + 1);
    if (preset.stationIndex >= 0) {
      setInspectorOpen(true);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setHudCollapsed(true);
      }
    } else {
      setInspectorOpen(false);
    }
  }, []);

  const handleSelectStationFrom3D = useCallback((stationIdx) => {
    setSelectedStationIdx(stationIdx);
    const matchingPreset = CAMERA_PRESETS.find((p) => p.stationIndex === stationIdx);
    setActivePresetId(matchingPreset ? matchingPreset.id : 'descaler');
    setInspectorOpen(true);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setHudCollapsed(true);
    }
    setLocalResetToken((n) => n + 1);
  }, []);

  const selectedZone = useMemo(
    () => (selectedStationIdx >= 0 ? ZONE_SPECS.find((z) => z.stationIndex === selectedStationIdx) : null),
    [selectedStationIdx],
  );

  const zoneEquipment = useMemo(() => {
    if (!selectedZone) return [];
    return EQUIPMENT_SPECS.filter((eq) => selectedZone.unitTags.includes(eq.kode));
  }, [selectedZone]);

  const activeTempRangeLabel = getActiveZoneTempRange(selectedStationIdx, params.suhuFurnace);

  // Daftar Unit Utama (asli Dashboard lama) dengan filter kategori
  const unitRows = useMemo(() => buildUnitRows(params, metrics), [params, metrics]);
  const filteredUnits = useMemo(
    () => (unitFilter === 'Semua' ? unitRows : unitRows.filter((u) => u.kategori === unitFilter)),
    [unitRows, unitFilter],
  );

  // Dukungan toggle Cutaway lokal pada panel inspeksi kanan (Reheating Furnace & Rolling Mill)
  const isFurnaceSelected = selectedZone?.id === 'furnace';
  const isMillSelected = selectedZone?.id === 'rolling-mill';
  const supportsLocalCutaway = isFurnaceSelected || isMillSelected;
  const isZoneCutawayActive = isFurnaceSelected
    ? cutaway || localCutaway.furnace
    : isMillSelected
      ? cutaway || localCutaway.rollingMill
      : false;

  const handleToggleZoneCutaway = useCallback(() => {
    if (!selectedZone) return;
    const key = selectedZone.id === 'furnace' ? 'furnace' : 'rollingMill';
    if (cutaway) {
      setCutaway(false);
      setLocalCutaway((prev) => ({ ...prev, [key]: false }));
    } else {
      setLocalCutaway((prev) => ({ ...prev, [key]: !prev[key] }));
    }
  }, [cutaway, selectedZone]);

  const { massa, energi, listrik } = metrics;

  return (
    <div className="flex w-full flex-col bg-[#0B0F19] text-[#F1F5F9]">
      {/* ==================== 0. BAR KONTROL SIMULASI MOBILE (< 768px) — DI DESKTOP MELAYANG DI DALAM 3D ==================== */}
      <div className="no-scrollbar flex flex-nowrap items-center justify-between gap-1.5 overflow-x-auto border-b border-white/[0.08] bg-[#111827]/90 px-2.5 py-1.5 text-[#F1F5F9] backdrop-blur-md md:hidden">
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/80 px-1.5 py-1 text-[10px] font-semibold text-[#94A3B8]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isRunning
                  ? 'bg-[#F97316] shadow-[0_0_6px_rgba(249,115,22,0.85)]'
                  : 'bg-[#64748B]'
              }`}
            />
            <span className="num uppercase tracking-wider">{isRunning ? 'RUN' : 'PAUSE'}</span>
          </div>

          <button
            type="button"
            onClick={onToggleRun}
            title={isRunning ? 'Jeda simulasi jalur' : 'Jalankan simulasi jalur'}
            className="flex h-7 items-center gap-1 rounded-[4px] border border-white/[0.1] bg-[#1E293B]/80 px-2 text-[11px] font-medium text-[#F1F5F9] transition-colors hover:bg-[#334155]"
          >
            {isRunning ? <Pause size={12} strokeWidth={1.9} /> : <Play size={12} strokeWidth={1.9} />}
            <span>{isRunning ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onResetAll}
            title="Reset simulasi, parameter & kamera ke kondisi desain default"
            className="flex h-7 items-center gap-1 rounded-[4px] border border-white/[0.1] bg-[#1E293B]/80 px-2 text-[11px] font-medium text-[#94A3B8] transition-colors hover:bg-[#334155] hover:text-[#F8FAFC]"
          >
            <RotateCcw size={12} strokeWidth={1.9} />
            <span>Reset</span>
          </button>

          <div
            className="inline-flex h-7 items-center overflow-hidden rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/75"
            role="group"
            aria-label="Kecepatan simulasi"
          >
            {SPEED_OPTIONS.map((spd, idx) => {
              const isSelected = speedMultiplier === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSpeedChange?.(spd)}
                  aria-pressed={isSelected}
                  title={`Kecepatan simulasi ${spd}x`}
                  className={`num flex h-full items-center px-1.5 text-[10.5px] font-medium transition-colors ${
                    idx > 0 ? 'border-l border-white/[0.08]' : ''
                  } ${
                    isSelected
                      ? 'bg-[#F97316] font-semibold text-white'
                      : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                  }`}
                >
                  {spd}x
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ==================== 1. VIEWPORT 3D FULL-BLEED + FLOATING HUD ==================== */}
      <div className="relative h-[64svh] min-h-[min(420px,calc(100svh-96px))] max-h-[620px] w-full overflow-hidden border-b border-white/[0.08] bg-[#0B0F19] md:h-[calc(100vh-52px)] md:min-h-[540px] md:max-h-none">
        {/* Viewport 3D Dominan Full-Bleed */}
        <div className="h-full w-full">
          <PlantScene
            params={params}
            variant="macro"
            mode={cameraMode}
            customPose={customPose}
            showLabels={showLabels}
            showDimensions={showDimensions}
            cutaway={cutaway}
            furnaceCutaway={localCutaway.furnace}
            millCutaway={localCutaway.rollingMill}
            showFlow={isRunning}
            thermalMode={thermalMode}
            activeStationIndex={selectedStationIdx}
            onSelectStation={handleSelectStationFrom3D}
            resetToken={combinedResetToken}
            onReady={handleSceneReady}
          />
          {!sceneReady && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#0B0F19]/85 backdrop-blur-sm">
              <div className="cad-floating flex items-center gap-2 px-3.5 py-2 text-[11.5px] font-medium text-[#F1F5F9]">
                <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-[#F97316] border-t-transparent" />
                <span>Menyiapkan pabrik 3D HRM-STEEL…</span>
              </div>
            </div>
          )}
        </div>

        {/* 1-TOP. Floating Simulation Control Bar (khusus Desktop >= 768px melayang di atas canvas full-bleed) */}
        <div className="cad-floating absolute inset-x-3 top-3 z-20 hidden items-center justify-between gap-2 px-2.5 py-1.5 text-[#F1F5F9] md:flex">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/75 px-2 py-1 text-[10.5px] font-semibold text-[#94A3B8]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isRunning
                    ? 'bg-[#F97316] shadow-[0_0_6px_rgba(249,115,22,0.85)]'
                    : 'bg-[#64748B]'
                }`}
              />
              <span className="num uppercase tracking-wider">{isRunning ? 'RUN' : 'PAUSE'}</span>
            </div>

            <button
              type="button"
              onClick={onToggleRun}
              title={isRunning ? 'Jeda simulasi jalur' : 'Jalankan simulasi jalur'}
              className="flex h-7 items-center gap-1.5 rounded-[4px] border border-white/[0.1] bg-[#1E293B]/75 px-2.5 text-[11.5px] font-medium text-[#F1F5F9] transition-colors hover:border-[#F97316]/50 hover:bg-[#334155]"
            >
              {isRunning ? <Pause size={12} strokeWidth={1.9} /> : <Play size={12} strokeWidth={1.9} />}
              <span>{isRunning ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={onResetAll}
              title="Reset simulasi, parameter & kamera ke kondisi desain default"
              className="flex h-7 items-center gap-1.5 rounded-[4px] border border-white/[0.1] bg-[#1E293B]/75 px-2.5 text-[11.5px] font-medium text-[#94A3B8] transition-colors hover:bg-[#334155] hover:text-[#F8FAFC]"
            >
              <RotateCcw size={12} strokeWidth={1.9} />
              <span>Reset</span>
            </button>

            <div
              className="inline-flex h-7 items-center overflow-hidden rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/70"
              role="group"
              aria-label="Kecepatan simulasi"
            >
              {SPEED_OPTIONS.map((spd, idx) => {
                const isSelected = speedMultiplier === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onSpeedChange?.(spd)}
                    aria-pressed={isSelected}
                    title={`Kecepatan simulasi ${spd}x`}
                    className={`num flex h-full items-center px-2 text-[11px] font-medium transition-colors ${
                      idx > 0 ? 'border-l border-white/[0.08]' : ''
                    } ${
                      isSelected
                        ? 'bg-[#F97316] font-semibold text-white'
                        : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {spd}x
                  </button>
                );
              })}
            </div>
          </div>

          <LiveSimTopRight
            params={params}
            metrics={metrics}
            selectedStationIdx={selectedStationIdx}
            onOpenStationDetail={onOpenStationDetail}
          />
        </div>

        {/* Thermal Legend saat mode thermal aktif */}
        {thermalMode && (
          <div className="pointer-events-none absolute left-1/2 top-11 z-10 -translate-x-1/2 md:top-[58px]">
            <ThermalLegend suhuFurnace={params.suhuFurnace} />
          </div>
        )}

        {/* 1A. Floating HUD Telemetri Lini (Kiri Atas, Dark Glassmorphism, Collapsible, Terisolasi) */}
        <TelemetryHudPanel
          params={params}
          metrics={metrics}
          hudCollapsed={hudCollapsed}
          onToggleCollapse={handleToggleHudCollapse}
          onParamChange={onParamChange}
        />

        {/* 1B. Bar Pemilih Kamera Preset & Mode CAD (Horizontal Scroll + Dark Fade di Mobile, 1 Baris Melayang di Desktop) */}
        <div className="cad-floating absolute bottom-2.5 left-1/2 z-20 w-[calc(100%-16px)] max-w-fit -translate-x-1/2 overflow-hidden text-[#F1F5F9] md:bottom-3 md:w-auto md:max-w-[calc(100%-24px)]">
          {/* Penanda dark fade kiri & kanan khusus mobile saat bar bisa digeser horizontal */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-7 bg-gradient-to-r from-[#111827] via-[#111827]/90 to-transparent transition-opacity duration-150 md:hidden ${
              camFade.left ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#111827] via-[#111827]/90 to-transparent transition-opacity duration-150 md:hidden ${
              camFade.right ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div
            ref={cameraBarRef}
            onScroll={updateCameraBarFade}
            className="no-scrollbar flex touch-pan-x items-center gap-0.5 overflow-x-auto px-2 py-1"
          >
            <div className="mr-1 hidden shrink-0 items-center gap-1 pl-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] xl:flex">
              <Video size={11} className="text-[#F97316]" />
              <span>Kamera</span>
            </div>

            {CAMERA_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-1 text-[10.5px] font-medium transition-colors ${
                    isActive
                      ? 'border-[#F97316]/70 bg-[#F97316]/20 text-[#FDBA74]'
                      : 'border-transparent bg-transparent text-[#94A3B8] hover:border-white/[0.1] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span className="num text-[9.5px] opacity-80">{preset.kode}</span>
                  <span>{preset.label}</span>
                </button>
              );
            })}

            <div className="mx-1 h-4 w-[1px] shrink-0 bg-white/[0.12]" />

            {/* Toggle CAD Views */}
            <button
              type="button"
              onClick={() => setCutaway((v) => !v)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-1 text-[10.5px] font-medium transition-colors ${
                cutaway
                  ? 'border-[#38BDF8]/70 bg-[#38BDF8]/20 text-[#7DD3FC]'
                  : 'border-white/[0.08] bg-[#0B0F19]/50 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
              }`}
              title="Mode Potong (Cutaway)"
            >
              <Layers size={11} />
              <span>Cutaway</span>
            </button>

            <button
              type="button"
              onClick={() => setThermalMode((v) => !v)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-1 text-[10.5px] font-medium transition-colors ${
                thermalMode
                  ? 'border-[#F97316] bg-[#F97316] text-white'
                  : 'border-white/[0.08] bg-[#0B0F19]/50 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
              }`}
              title="Peta Termal 3D"
            >
              <Thermometer size={11} />
              <span>Termal</span>
            </button>

            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-1 text-[10.5px] font-medium transition-colors ${
                showLabels
                  ? 'border-white/[0.2] bg-white/[0.1] text-[#F8FAFC]'
                  : 'border-white/[0.08] bg-[#0B0F19]/50 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
              }`}
              title="Tampilkan / sembunyikan label zona 3D"
            >
              <Tag size={11} />
              <span className="hidden sm:inline">Label</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDimensions((v) => !v)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-1 text-[10.5px] font-medium transition-colors ${
                showDimensions
                  ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#7DD3FC]'
                  : 'border-white/[0.08] bg-[#0B0F19]/50 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
              }`}
              title="Garis dimensi CAD 3D"
            >
              <Ruler size={11} />
              <span className="hidden sm:inline">Dimensi</span>
            </button>
          </div>
        </div>

        {/* 1C. Right Inspector Drawer (Muncul saat Zona / Mesin Dipilih, Dark Glassmorphism) */}
        {inspectorOpen && selectedZone && (
          <aside className="cad-floating absolute bottom-14 right-2.5 top-2.5 z-20 flex w-[calc(100%-20px)] max-w-[320px] flex-col overflow-hidden md:bottom-16 md:right-3 md:top-[58px] md:w-[320px]">
            <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] bg-[#0B0F19]/60 px-3.5 py-2.5">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="num rounded-[4px] bg-[#F97316] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {selectedZone.kode}
                  </span>
                  <span className="num text-[10.5px] font-medium text-[#38BDF8]">
                    {selectedZone.unitTags.join(' · ')}
                  </span>
                </div>
                <h2 className="mt-1 text-[13px] font-semibold leading-snug text-[#F8FAFC]">
                  {selectedZone.nama}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-white/[0.1] bg-[#1E293B]/80 text-[#94A3B8] hover:bg-[#334155] hover:text-[#F8FAFC]"
                aria-label="Tutup panel inspeksi"
              >
                <X size={13} />
              </button>
            </div>

            <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5 text-[12px]">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 p-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Suhu Operasi Zona</div>
                  <div className="num mt-0.5 text-[12.5px] font-semibold text-[#F97316]">
                    {activeTempRangeLabel}
                  </div>
                </div>
                <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 p-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Rentang Sumbu X</div>
                  <div className="num mt-0.5 text-[11.5px] font-semibold text-[#F8FAFC]">
                    {selectedZone.rentangX}
                  </div>
                </div>
              </div>

              {supportsLocalCutaway && (
                <div className="flex items-center justify-between gap-2 rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2.5 py-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#F8FAFC]">Inspeksi Interior</div>
                    <div className="text-[10px] leading-tight text-[#94A3B8]">
                      {isFurnaceSelected
                        ? 'Buka cladding untuk lihat refraktori, burner & billet'
                        : 'Buka housing depan untuk lihat rol kerja & strip panas'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleZoneCutaway}
                    aria-pressed={isZoneCutawayActive}
                    className={`flex shrink-0 items-center gap-1 rounded-[4px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                      isZoneCutawayActive
                        ? 'border-[#F97316] bg-[#F97316] text-white'
                        : 'border-white/[0.12] bg-[#1E293B]/80 text-[#F1F5F9] hover:bg-[#334155]'
                    }`}
                  >
                    <Layers size={11} />
                    <span>Cutaway</span>
                  </button>
                </div>
              )}

              <div className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/50 p-2.5 text-[11px]">
                <div className="flex justify-between py-0.5">
                  <span className="text-[#94A3B8]">Kapasitas</span>
                  <span className="num font-medium text-[#F8FAFC]">{selectedZone.kapasitasRingkas}</span>
                </div>
                <div className="flex justify-between border-t border-white/[0.06] py-1">
                  <span className="text-[#94A3B8]">Beban Energi</span>
                  <span className="num text-right font-medium text-[#F8FAFC]">{selectedZone.bebanEnergiRingkas}</span>
                </div>
                <div className="flex justify-between border-t border-white/[0.06] pt-1">
                  <span className="text-[#94A3B8]">Bounding Y / Z</span>
                  <span className="num text-right text-[10.5px] text-[#94A3B8]">
                    Y: {selectedZone.rentangY.split(' ')[0]}.. | Z: {selectedZone.rentangZ}
                  </span>
                </div>
              </div>

              <div>
                <div className="eyebrow mb-1">Deskripsi Operasi</div>
                <p className="text-[11.5px] leading-relaxed text-[#CBD5E1]">{selectedZone.ringkasan}</p>
              </div>

              <div className="space-y-2 border-t border-white/[0.08] pt-2.5">
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#F8FAFC]">
                    Mekanisme &amp; Metalurgi
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">{selectedZone.metalurgi}</p>
                </div>
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#F8FAFC]">
                    Perpindahan Panas
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">
                    {selectedZone.perpindahanPanas}
                  </p>
                </div>
              </div>

              {zoneEquipment.length > 0 && (
                <div className="border-t border-white/[0.08] pt-2.5">
                  <div className="eyebrow mb-1.5">Spesifikasi Peralatan ({zoneEquipment.length})</div>
                  <div className="flex flex-col gap-1.5">
                    {zoneEquipment.map((eq) => (
                      <div
                        key={eq.kode}
                        className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 p-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="num font-semibold text-[#F8FAFC]">{eq.kode}</span>
                          <span className="num rounded-[3px] border border-[#F97316]/30 bg-[#F97316]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#FDBA74]">
                            {eq.dayaLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 font-medium text-[#E2E8F0]">{eq.nama}</div>
                        <div className="num mt-1 text-[10.5px] text-[#94A3B8]">{eq.kapasitas}</div>
                        <div className="mt-0.5 text-[10px] text-[#94A3B8]">{eq.material}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-white/[0.08] bg-[#0B0F19]/60 p-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('equipment')}
                className="flex flex-1 items-center justify-center gap-1 rounded-[4px] border border-white/[0.1] bg-[#1E293B]/80 py-1.5 text-[11px] font-medium text-[#F1F5F9] hover:bg-[#334155]"
              >
                <span>Katalog Alat</span>
                <ArrowUpRight size={12} />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('neraca')}
                className="flex flex-1 items-center justify-center gap-1 rounded-[4px] border border-[#F97316] bg-[#F97316] py-1.5 text-[11px] font-medium text-white hover:bg-[#EA580C]"
              >
                <span>Lihat Neraca</span>
                <ArrowUpRight size={12} />
              </button>
            </div>
          </aside>
        )}

        {!inspectorOpen && selectedZone && (
          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="cad-floating absolute right-3 top-2.5 z-20 flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#F1F5F9] hover:border-[#F97316]/60 md:top-[58px]"
          >
            <Eye size={12} className="text-[#F97316]" />
            <span>Inspeksi {selectedZone.kode}</span>
          </button>
        )}
      </div>

      {/* ==================== 2. RINGKASAN DASHBOARD DI BAWAH VIEWPORT 3D ==================== */}
      <section className="mobile-safe-bottom mx-auto flex w-full max-w-[1440px] flex-col gap-3.5 px-4 py-4 lg:px-6">
        {/* 2A. 4 Kartu KPI Utama (Produksi Baja Jadi + Billet Masuk + Energi Gas Alam + Listrik & Kalor) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="cad-panel border-b-2 border-b-[#F97316] px-4 py-3">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              PRODUKSI BAJA JADI
            </div>
            <div className="num mt-1 flex items-baseline gap-1.5">
              <span className="text-[19px] font-bold text-[#F8FAFC]">{fmt(massa.produksiTahunan)}</span>
              <span className="text-[11.5px] font-medium text-[#94A3B8]">t/th</span>
            </div>
            <div className="num mt-1 text-[11px] text-[#94A3B8]">
              {fmt(massa.produkTonJam, 1)} t/jam · {fmt(massa.persenKapasitasDesain, 0)}% desain
            </div>
          </div>

          <div className="cad-panel border-b-2 border-b-[#64748B] px-4 py-3">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              BILLET MASUK
            </div>
            <div className="num mt-1 flex items-baseline gap-1.5">
              <span className="text-[19px] font-bold text-[#F8FAFC]">{fmt(massa.mIn)}</span>
              <span className="text-[11.5px] font-medium text-[#94A3B8]">kg/jam</span>
            </div>
            <div className="num mt-1 text-[11px] text-[#94A3B8]">
              yield baja 96,0% · loss 4,0%
            </div>
          </div>

          <div className="cad-panel border-b-2 border-b-[#FF5A1F] px-4 py-3">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              ENERGI GAS ALAM
            </div>
            <div className="num mt-1 flex items-baseline gap-1.5">
              <span className="text-[19px] font-bold text-[#F8FAFC]">{fmt(energi.qFuelGjJam, 2)}</span>
              <span className="text-[11.5px] font-medium text-[#94A3B8]">GJ/jam</span>
            </div>
            <div className="num mt-1 text-[11px] text-[#94A3B8]">
              {fmt(energi.gasNm3Jam)} Nm³/j · {fmt(energi.intensitasTermalGjPerTon, 2)} GJ/t
            </div>
          </div>

          <div
            className="cad-panel border-b-2 border-b-[#38BDF8] px-4 py-3"
            title={`Total panas dilepas = Input Termal Q_fuel (${fmt(energi.qFuelMw, 2)} MW); porsi Cooling Bed ${fmt(metrics.panasDilepas[3].mw, 2)} MW dengan Q_cool bersih ${fmt(energi.qCoolMw, 2)} MW`}
          >
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              LISTRIK &amp; KALOR
            </div>
            <div className="num mt-1 flex items-baseline gap-1.5">
              <span className="text-[19px] font-bold text-[#F8FAFC]">{fmt(listrik.pElecMw, 2)}</span>
              <span className="text-[11.5px] font-medium text-[#94A3B8]">MW</span>
            </div>
            <div className="num mt-1 text-[11px] text-[#94A3B8]">
              {fmt(energi.intensitasListrikKwhPerTon, 1)} kWh/t · Lepas {fmt(energi.totalPanasDilepasMw, 2)} MW
            </div>
          </div>
        </div>

        {/* 2B. Garis Alur Proses Bertitik Oranye (6 Zona Interaktif, Terisolasi) */}
        <ProcessFlowStrip
          params={params}
          metrics={metrics}
          selectedStationIdx={selectedStationIdx}
          onSelectStation={handleSelectStationFrom3D}
          onNavigateTab={onNavigateTab}
        />

        {/* 2C. Dua Grafik Ringkasan Asli Berdampingan (ditunda 1 frame pasca-3D agar render awalan WebGL bebas rebutan CPU) */}
        {sceneReady ? (
          <Plant3DChartsGrid params={params} metrics={metrics} />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="cad-panel h-[236px]" />
            <div className="cad-panel h-[236px]" />
          </div>
        )}

        {/* 2D. Daftar Unit Utama (6 Zona + Filter Kategori + Shortcut Inspeksi CAD) */}
        <div className="cad-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="eyebrow text-[#F8FAFC]">Unit Utama</span>
              <span className="num rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-1.5 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                6 Zona
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {UNIT_CATEGORIES.map((cat) => {
                const active = unitFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setUnitFilter(cat)}
                    className={`rounded-[4px] border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-[#F97316] bg-[#F97316] text-white'
                        : 'border-white/[0.08] bg-[#0B0F19]/60 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredUnits.map((u) => {
              const isSelected = u.idx === selectedStationIdx;
              return (
                <button
                  key={u.kode}
                  type="button"
                  onClick={() => {
                    handleSelectStationFrom3D(u.idx);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`group flex items-start justify-between gap-3 rounded-[6px] border px-3.5 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#F97316]/70 bg-[#F97316]/12'
                      : 'border-white/[0.08] bg-[#0B0F19]/55 hover:border-white/[0.18] hover:bg-[#1E293B]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="num rounded-[3px] bg-[#1E293B] px-1.5 py-0.5 text-[10px] font-bold text-[#38BDF8]">
                        0{u.idx + 1}
                      </span>
                      <span className="num text-xs font-bold text-[#F8FAFC]">{u.kode}</span>
                    </div>
                    <div className="mt-1 truncate text-[12px] font-semibold text-[#F1F5F9]">{u.nama}</div>
                    <div className="num mt-0.5 truncate text-[10.5px] text-[#94A3B8]">{u.sub}</div>
                  </div>
                  <div className="num shrink-0 text-right">
                    <div className={`text-xs font-bold ${u.hot ? 'text-[#F97316]' : 'text-[#38BDF8]'}`}>
                      {u.suhu}
                    </div>
                    <span className="mt-1.5 inline-block text-[10px] font-semibold text-[#F97316] opacity-80 transition-opacity group-hover:opacity-100">
                      Fokus 3D →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
