import { useCallback, useMemo, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Thermometer,
  Wind,
} from 'lucide-react';
import PlantScene from '../components/three/PlantScene';
import ThermalLegend from '../components/three/ThermalLegend';
import {
  PARAMETER_RANGES,
  getProcessStations,
  getStationTelemetry,
} from '../data/plantCalculations';
import { fmt } from '../utils/format';

const DETAIL_TABS = [
  { id: 'mekanisme', label: 'Proses utama' },
  { id: 'metalurgi', label: 'Metalurgi' },
  { id: 'perpindahanPanas', label: 'Perpindahan panas' },
  { id: 'ringkasan', label: 'Ringkasan' },
];

/** Mini-widget kanan bawah Dock (menyesuaikan stasiun aktif seperti gaya CNR). */
function StationVisualWidget({ stationIndex, params, results }) {
  const { massa, profilSuhu } = results;

  // Stasiun 04 (Rolling Mill): Penampang Batang Tereduksi (150×150 mm -> Ø 16,0 mm)
  if (stationIndex === 3) {
    return (
      <div className="flex h-full flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#F8FAFC]">Penampang batang tereduksi</span>
          <span className="num shrink-0 text-[10.5px] font-semibold text-[#F97316]">Reduksi 99,1%</span>
        </div>
        <div className="mt-2 flex items-center gap-3 md:mt-0 md:gap-4">
          <svg width={72} height={72} viewBox="0 0 76 76" className="shrink-0 md:h-[76px] md:w-[76px]">
            <rect
              x={8}
              y={8}
              width={60}
              height={60}
              rx={5}
              fill="rgba(249,115,22,0.08)"
              stroke="#475569"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            <rect
              x={21}
              y={21}
              width={34}
              height={34}
              rx={4}
              fill="rgba(249,115,22,0.22)"
              stroke="#F97316"
              strokeWidth={1.2}
            />
            <circle cx={38} cy={38} r={7} fill="#FF5A1F" />
          </svg>
          <div className="num flex flex-col gap-1 text-xs">
            <div className="text-[11px] text-[#94A3B8]">
              Billet awal: <b className="text-[#F8FAFC]">150 × 150 mm</b>
            </div>
            <div className="text-[11px] text-[#94A3B8]">
              Pasca-Roughing: <b className="text-[#F8FAFC]">~85 × 85 mm</b>
            </div>
            <div className="text-sm font-bold text-[#F97316]">Ø 16,0 mm</div>
            <div className="text-[10.5px] text-[#94A3B8]">
              Keluar F4 · {fmt(params.kecepatanRolling, 1)} m/s
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Stasiun 05 & 06 (Cooling Bed & Bundling): Neraca Logam / Massa Pabrik
  if (stationIndex >= 4) {
    const rows = [
      { label: 'Produk jadi (96%)', val: massa.mOut, pct: 96, color: '#F97316' },
      { label: 'Crop end scrap (2,2%)', val: massa.cropEnd, pct: 2.2, color: '#38BDF8' },
      { label: 'Mill scale loss (1,8%)', val: massa.millScale, pct: 1.8, color: '#94A3B8' },
    ];
    return (
      <div className="flex h-full flex-col justify-between gap-2 md:gap-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#F8FAFC]">Neraca logam pabrik</span>
          <span className="num shrink-0 text-[10.5px] text-[#94A3B8]">Umpan {fmt(massa.mIn)} kg/j</span>
        </div>
        <div className="flex flex-col gap-2">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="min-w-0 truncate text-[#94A3B8]">{r.label}</span>
                <span className="num shrink-0 font-semibold text-[#F8FAFC]">{fmt(r.val)} kg/j</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(4, r.pct)}%`, background: r.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Stasiun 01–03: Mini Profil Suhu Sepanjang Lini (SVG Sparkline bersih dengan label sumbu X)
  const w = 260;
  const h = 84;
  const padX = 16;
  const padTop = 10;
  const padBottom = 22;
  const shortAxis = ['Yard', 'Furn', 'Desc', 'Rgh', 'Fin', 'Cool', 'Bnd'];
  const pts = profilSuhu.map((p, i) => {
    const x = padX + (i / (profilSuhu.length - 1)) * (w - padX * 2);
    const y = h - padBottom - (p.suhu / 1350) * (h - padTop - padBottom);
    return { x, y, suhu: p.suhu, singkat: p.singkat, axis: shortAxis[i] ?? p.singkat };
  });
  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(h - padBottom).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(h - padBottom).toFixed(1)} Z`;
  const activeDot = pts[Math.min(stationIndex, pts.length - 1)];

  return (
    <div className="flex h-full flex-col justify-between gap-1.5 pb-1 md:gap-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#F8FAFC]">Profil suhu lini (°C)</span>
        <span className="num shrink-0 text-[10.5px] font-semibold text-[#F97316]">
          {fmt(activeDot.suhu)} °C ({activeDot.singkat})
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-[92px] w-full">
        <defs>
          <linearGradient id="miniSuhuGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={h - padBottom} x2={w - padX} y2={h - padBottom} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
        <path d={areaD} fill="url(#miniSuhuGrad)" />
        <path d={lineD} fill="none" stroke="#F97316" strokeWidth={1.8} />
        {pts.map((p, i) => (
          <g key={p.singkat}>
            <circle
              cx={p.x}
              cy={p.y}
              r={i === stationIndex ? 4.2 : 2.3}
              fill={i === stationIndex ? '#F97316' : '#0B0F19'}
              stroke="#F97316"
              strokeWidth={1.6}
            />
            <text
              x={p.x}
              y={h - 6}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={i === stationIndex ? 700 : 500}
              fill={i === stationIndex ? '#F97316' : '#94A3B8'}
            >
              {p.axis}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/**
 * Tab 2 — Alur Proses / Studio Inspeksi CAD 3D per Stasiun (gaya CNR Panel #2):
 * - Panel Kiri: switcher stasiun 01–06 + tabel telemetri live 10 baris + mini 3 slider.
 * - Kanan Atas: Kanvas 3D Studio putih murni dengan toolbar CAD [Label | Ukuran | Potong | Aliran | Bongkar | Putar Alur | Reset].
 * - Kanan Bawah: Dock info bertab (Proses utama / Metalurgi / Perpindahan panas) + widget visual live.
 */
export default function AlurProsesPage({
  params,
  results,
  activeStation,
  onStationChange,
  onParamChange,
  onParamReset,
}) {
  // Toolbar CAD 3D (6 kontrol interaktif persis gaya CNR)
  const [showLabels, setShowLabels] = useState(true);
  const [showDimensions, setShowDimensions] = useState(false);
  const [cutaway, setCutaway] = useState(false);
  const [showFlow, setShowFlow] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [thermalMode, setThermalMode] = useState(false);
  const [flyThrough, setFlyThrough] = useState(false);
  const [commandToken, setCommandToken] = useState(0);
  const [detailTab, setDetailTab] = useState('mekanisme');
  const [showMiniSliders, setShowMiniSliders] = useState(false);

  const stations = useMemo(() => getProcessStations(results), [results]);
  const station = stations[activeStation] ?? stations[0];
  const telemetry = useMemo(
    () => getStationTelemetry(activeStation, results),
    [activeStation, results],
  );

  const customPose = useMemo(
    () => ({ position: station.cameraPos, target: station.cameraTarget }),
    [station.cameraPos, station.cameraTarget],
  );

  const selectStation = useCallback(
    (idx) => {
      setFlyThrough(false);
      onStationChange(idx);
      setCommandToken((n) => n + 1);
    },
    [onStationChange],
  );

  const handlePrev = useCallback(() => {
    selectStation(activeStation > 0 ? activeStation - 1 : stations.length - 1);
  }, [activeStation, stations.length, selectStation]);

  const handleNext = useCallback(() => {
    selectStation(activeStation < stations.length - 1 ? activeStation + 1 : 0);
  }, [activeStation, stations.length, selectStation]);

  const handleToggleFly = useCallback(() => {
    setFlyThrough((prev) => {
      if (!prev) setCommandToken((n) => n + 1);
      return !prev;
    });
  }, []);

  const handleReset = useCallback(() => {
    setFlyThrough(false);
    setShowDimensions(false);
    setCutaway(false);
    setExploded(false);
    setThermalMode(false);
    setShowFlow(true);
    setCommandToken((n) => n + 1);
  }, []);

  const handleUserInteract = useCallback(() => {
    setFlyThrough(false);
  }, []);

  const cadButtons = [
    { id: 'label', label: 'Label', icon: Eye, active: showLabels, toggle: () => setShowLabels((v) => !v) },
    { id: 'ukuran', label: 'Ukuran', icon: Ruler, active: showDimensions, toggle: () => setShowDimensions((v) => !v) },
    { id: 'potong', label: 'Potong', icon: Scissors, active: cutaway, toggle: () => setCutaway((v) => !v) },
    { id: 'aliran', label: 'Aliran', icon: Wind, active: showFlow, toggle: () => setShowFlow((v) => !v) },
    { id: 'bongkar', label: 'Bongkar', icon: Box, active: exploded, toggle: () => setExploded((v) => !v) },
    { id: 'termal', label: 'Termal IR', icon: Thermometer, active: thermalMode, toggle: () => setThermalMode((v) => !v) },
  ];

  return (
    <div className="mobile-safe-bottom flex min-h-[calc(100vh-52px)] w-full select-none flex-col gap-3 overflow-x-hidden bg-[#0B0F19] p-3 text-[#F1F5F9] md:h-[calc(100vh-52px)] md:min-h-0 md:flex-row md:gap-0 md:overflow-hidden md:p-0">
      {/* ==================== SIDEBAR KIRI: TELEMETRI STASIUN ==================== */}
      <aside className="flex w-full shrink-0 flex-col rounded-[6px] border border-white/[0.08] bg-[#111827]/85 backdrop-blur-md md:w-[272px] md:rounded-none md:border-0 md:border-r md:border-white/[0.08]">
        {/* Header Switcher Stasiun 01–06 */}
        <div className="border-b border-white/[0.08] px-3 py-2.5 md:px-3.5 md:py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="num text-[10px] font-bold uppercase tracking-wider text-[#F97316] md:text-[10.5px]">
              Stasiun {station.nomor} / 06
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrev}
                className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/60 text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC] md:h-6 md:w-6"
                title="Stasiun sebelumnya"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/60 text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F8FAFC] md:h-6 md:w-6"
                title="Stasiun selanjutnya"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <h1 className="mt-1 text-[13.5px] font-bold leading-snug text-[#F8FAFC] md:mt-1.5 md:text-sm">
            {station.judul}
          </h1>
          <div className="mt-0.5 truncate text-[10.5px] text-[#38BDF8] md:text-[11px]">{station.unitTag}</div>

          {/* 6 Tombol Cepat 01–06 */}
          <div className="mt-2 grid grid-cols-6 gap-1 md:mt-2.5">
            {stations.map((st, idx) => {
              const active = idx === activeStation;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => selectStation(idx)}
                  title={`${st.nomor}. ${st.judul}`}
                  className={`num rounded-[4px] border py-1.5 text-[11px] font-bold transition-colors md:py-1 ${
                    active
                      ? 'border-[#F97316] bg-[#F97316] text-white'
                      : 'border-white/[0.08] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-white/[0.2] hover:text-[#F8FAFC]'
                  }`}
                >
                  {st.nomor}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tabel Telemetri Key-Value Real-Time */}
        <div className="px-3 py-2 md:flex-1 md:overflow-y-auto md:px-3.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="eyebrow text-[10px] md:text-[11px]">Parameter Operasi</span>
            <span className="num shrink-0 text-[10px] font-semibold text-[#F97316]">{station.suhuRingkas}</span>
          </div>
          <dl className="divide-y divide-white/[0.06] text-[11px] md:text-[11.5px]">
            {telemetry.map((row) => (
              <div key={row.k} className="flex items-center justify-between gap-2 py-1.5">
                <dt className="min-w-0 truncate text-[#94A3B8]">{row.k}</dt>
                <dd className="num shrink-0 font-semibold text-[#F8FAFC]">{row.v}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Toggle Mini 3 Slider di Dasar Sidebar */}
        <div className="shrink-0 rounded-b-[6px] border-t border-white/[0.08] bg-[#0B0F19]/60 px-3 py-2.5 md:rounded-none md:px-3.5">
          <button
            type="button"
            onClick={() => setShowMiniSliders((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-semibold text-[#E2E8F0] hover:text-[#F97316]"
          >
            <span className="flex items-center gap-1.5">
              <SlidersHorizontal size={13} className="text-[#F97316]" />
              Ubah Parameter Slider
            </span>
            <span className="text-[10.5px] text-[#94A3B8]">{showMiniSliders ? 'Tutup' : 'Buka'}</span>
          </button>

          {showMiniSliders && (
            <div className="mt-2.5 flex flex-col gap-2.5 border-t border-white/[0.08] pt-2.5">
              {Object.keys(PARAMETER_RANGES).map((id) => {
                const r = PARAMETER_RANGES[id];
                const val = params[id];
                const fill = ((val - r.min) / (r.max - r.min)) * 100;
                return (
                  <div key={id} className="flex flex-col gap-1">
                    <div className="flex justify-between text-[11px]">
                      <label htmlFor={`insp-${id}`} className="text-[#94A3B8]">
                        {r.label}
                      </label>
                      <span className="num font-semibold text-[#F8FAFC]">
                        {fmt(val, r.desimal)} {r.unit}
                      </span>
                    </div>
                    <input
                      id={`insp-${id}`}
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
              <button
                type="button"
                onClick={onParamReset}
                className="self-end text-[10.5px] font-semibold text-[#94A3B8] hover:text-[#F97316]"
              >
                Kembalikan Default
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ==================== AREA KANAN: STUDIO 3D CAD GELAP + DOCK BAWAH ==================== */}
      <div className="flex min-w-0 flex-1 flex-col gap-3 md:gap-0 md:overflow-hidden">
        {/* Kanvas 3D Studio Mesin Dark Industrial (adaptif portrait & landscape di mobile) */}
        <div className="relative h-[min(360px,58svh)] min-h-[260px] shrink-0 overflow-hidden rounded-[6px] border border-white/[0.08] bg-[#0E1525] select-none sm:h-[min(400px,62svh)] md:h-auto md:min-h-0 md:flex-1 md:rounded-none md:border-0">
          {/* Toolbar CAD Mengambang: strip geser horizontal di bawah pada mobile (< 768px), pojok kanan atas di desktop */}
          <div className="cad-floating no-scrollbar absolute bottom-2 left-2 right-2 z-20 flex touch-pan-x flex-nowrap items-center justify-start gap-1 overflow-x-auto p-1 md:bottom-auto md:left-auto md:right-3 md:top-2.5 md:flex-wrap md:justify-end md:overflow-visible">
            {cadButtons.map(({ id, label, icon: Icon, active, toggle }) => (
              <button
                key={id}
                type="button"
                onClick={toggle}
                aria-pressed={active}
                className={`flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 text-[10.5px] font-semibold transition-colors md:text-[11px] ${
                  active
                    ? id === 'termal'
                      ? 'border-[#F97316] bg-[#F97316] text-white'
                      : 'border-[#38BDF8]/60 bg-[#38BDF8]/18 text-[#7DD3FC]'
                    : 'border-transparent text-[#94A3B8] hover:bg-white/[0.07] hover:text-[#F8FAFC]'
                }`}
              >
                <Icon size={12} />
                <span>{label}</span>
              </button>
            ))}

            <span className="mx-0.5 h-4 w-px shrink-0 bg-white/[0.12]" />

            <button
              type="button"
              onClick={handleToggleFly}
              aria-pressed={flyThrough}
              className={`flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] px-2 text-[10.5px] font-semibold text-white transition-colors md:px-2.5 md:text-[11px] ${
                flyThrough ? 'bg-[#EA580C] hover:bg-[#C2410C]' : 'bg-[#F97316] hover:bg-[#EA580C]'
              }`}
            >
              {flyThrough ? <Pause size={12} /> : <Play size={12} />}
              <span>{flyThrough ? 'Jeda' : 'Putar Alur'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border border-white/[0.1] bg-[#1E293B]/80 px-2 text-[10.5px] font-semibold text-[#E2E8F0] hover:bg-[#334155] md:text-[11px]"
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          </div>

          {/* Indikator Mode Aktif (pojok kiri atas, Dark Floating HUD) */}
          <div className="cad-floating pointer-events-none absolute left-2 top-2 z-20 flex max-w-[calc(100%-16px)] items-center gap-1.5 px-2 py-1 text-[10.5px] font-semibold text-[#F8FAFC] md:left-3 md:top-2.5 md:max-w-none md:px-2.5 md:text-[11px]">
            <Flame size={13} className="shrink-0 text-[#F97316]" />
            <span className="truncate">
              {flyThrough
                ? 'Fly-Through Aliran Baja Aktif'
                : `${station.nomor}. ${station.judulSingkat} · ${station.rentangX}`}
            </span>
            {cutaway && (
              <span className="shrink-0 rounded-[3px] bg-[#38BDF8]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#7DD3FC] md:text-[9.5px]">
                POTONG
              </span>
            )}
            {exploded && (
              <span className="shrink-0 rounded-[3px] bg-[#F97316] px-1.5 py-0.5 text-[9px] font-bold text-white md:text-[9.5px]">
                BONGKAR
              </span>
            )}
          </div>

          {thermalMode && (
            <div className="pointer-events-none absolute left-2 top-11 z-10 md:bottom-3 md:left-3 md:top-auto">
              <ThermalLegend suhuFurnace={params.suhuFurnace} />
            </div>
          )}

          <div
            className="absolute inset-0"
            onPointerDown={() => window.getSelection?.()?.removeAllRanges()}
          >
            <PlantScene
              params={params}
              variant="studio"
              mode={flyThrough ? 'flythrough' : 'closeup'}
              playing={flyThrough}
              customPose={customPose}
              showLabels={showLabels}
              showDimensions={showDimensions}
              cutaway={cutaway}
              showFlow={showFlow}
              exploded={exploded}
              thermalMode={thermalMode}
              activeStationIndex={activeStation}
              onSelectStation={selectStation}
              onStationReach={onStationChange}
              onTourComplete={handleUserInteract}
              resetToken={commandToken}
              onUserInteract={handleUserInteract}
            />
          </div>
        </div>

        {/* ==================== DOCK BAWAH: PROSES UTAMA + WIDGET VISUAL ==================== */}
        <div className="grid shrink-0 grid-cols-1 gap-3 md:h-[176px] md:grid-cols-12 md:gap-0 md:border-t md:border-white/[0.08] md:bg-[#111827]/85 md:backdrop-blur-md">
          {/* Kiri (7 kolom di desktop, kartu penuh di mobile): Sub-tab Uraian Teknik Mesin */}
          <div className="col-span-1 flex min-h-0 flex-col rounded-[6px] border border-white/[0.08] bg-[#111827]/85 md:col-span-7 md:rounded-none md:border-0 md:border-r md:border-white/[0.08] md:bg-transparent">
            <div className="no-scrollbar flex shrink-0 touch-pan-x items-center gap-1 overflow-x-auto border-b border-white/[0.06] px-3 pt-2 md:px-4">
              {DETAIL_TABS.map((t) => {
                const active = detailTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`relative shrink-0 whitespace-nowrap px-2 pb-2 pt-1 text-[11px] font-semibold transition-colors md:px-2.5 md:text-[11.5px] ${
                      active ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                    }`}
                  >
                    {t.label}
                    <span
                      className={`absolute inset-x-1 bottom-0 h-0.5 rounded-full ${
                        active ? 'bg-[#F97316]' : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <div className="px-3 py-2.5 md:flex-1 md:overflow-y-auto md:px-4">
              <div className="text-xs font-semibold text-[#F8FAFC]">
                {station.nomor}. {station.judul}
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#CBD5E1] md:text-xs">{station[detailTab]}</p>
            </div>
          </div>

          {/* Kanan (5 kolom di desktop, kartu terpisah di bawah pada mobile): Widget Visual Dinamis */}
          <div className="col-span-1 rounded-[6px] border border-white/[0.08] bg-[#111827]/85 px-3 py-3 md:col-span-5 md:rounded-none md:border-0 md:bg-[#0B0F19]/40 md:px-4">
            <StationVisualWidget stationIndex={activeStation} params={params} results={results} />
          </div>
        </div>
      </div>
    </div>
  );
}
