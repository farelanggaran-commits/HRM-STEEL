import { memo, useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Flame,
  Gauge,
  PackageCheck,
  Scale,
  Scissors,
  Thermometer,
  Weight,
  Zap,
} from 'lucide-react';
import KpiCard from '../components/dashboard/KpiCard';
import { PLANT_DESIGN_BASIS } from '../data/engineeringSpecs';
import { useSimulationTelemetry } from '../simulation/simulationStore';
import { fmt } from '../utils/format';

const STREAM_BADGE = {
  baja: 'border-[#F97316]/40 bg-[#F97316]/15 text-[#FDBA74]',
  loss: 'border-red-500/40 bg-red-500/15 text-red-300',
  air: 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#7DD3FC]',
  gas: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  flue: 'border-white/[0.12] bg-[#1E293B]/80 text-[#CBD5E1]',
};

function TempTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-[4px] border border-white/[0.12] bg-[#0F172A]/95 px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur-md">
      <div className="font-semibold text-[#F8FAFC]">{d.titik}</div>
      <div className="num font-semibold text-[#F97316]">{fmt(d.suhu)} °C</div>
      <div className="num text-[10px] text-[#94A3B8]">Penampang: {d.dimensi}</div>
    </div>
  );
}

function PowerTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-[4px] border border-white/[0.12] bg-[#0F172A]/95 px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur-md">
      <div className="font-semibold text-[#F8FAFC]">{d.nama || d.area}</div>
      <div className="num font-semibold text-[#F97316]">{fmt(d.mw, 2)} MW</div>
      {d.persenBasis && <div className="num text-[10px] text-[#94A3B8]">{d.persenBasis}</div>}
    </div>
  );
}

/** Diagram SVG Penampang Reduksi Billet (150×150 mm -> Ø16,0 mm) dengan telemetri terisolasi. */
const BilletReductionDiagram = memo(function BilletReductionDiagram({ params, metrics }) {
  const liveTelemetry = useSimulationTelemetry(params, metrics);
  const schedule = metrics.livePassSchedule;
  const activePassId = liveTelemetry.activePassId;
  const maxBox = 56;
  const scaleSize = (sizeMm) => Math.max(9, Math.round((sizeMm / 150) * maxBox));

  return (
    <section className="cad-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
        <div>
          <h2 className="text-[13.5px] font-semibold text-[#F8FAFC]">
            Diagram Penampang Reduksi Billet (150×150 mm → Ø 16,0 mm · Reduksi Total 99,1%)
          </h2>
          <p className="text-[11px] text-[#94A3B8]">
            Progresi ukuran penampang, luas area, dan kecepatan keluar sinkron kontinuitas volume (A·v konstan).
          </p>
        </div>
        <span className="num rounded-[4px] border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
          DISTRIBUSI PER STAND: BASELINE — PERLU VERIFIKASI USER
        </span>
      </div>

      <div className="mt-3 overflow-x-auto">
        <div className="grid min-w-[820px] grid-cols-8 gap-2">
          {schedule.map((stage) => {
            const px = scaleSize(stage.sizeMm);
            const isRound = stage.shape === 'round';
            const isLivePass = activePassId === stage.id;
            return (
              <div
                key={stage.id}
                className={`flex flex-col items-center justify-between rounded-[4px] border p-2.5 text-center transition-colors ${
                  isLivePass
                    ? 'border-[#F97316] bg-[#F97316]/15'
                    : 'border-white/[0.08] bg-[#0B0F19]/60'
                }`}
              >
                <div className="flex w-full items-center justify-between text-[10px]">
                  <span
                    className={`num rounded-[3px] px-1.5 py-0.5 font-semibold text-white ${
                      isLivePass ? 'bg-[#F97316]' : 'bg-[#1E293B]'
                    }`}
                  >
                    {stage.id}
                  </span>
                  <span className="num font-medium text-[#F97316]">{stage.suhuLiveC}°C</span>
                </div>

                {/* Visual Penampang Proporsional */}
                <div className="my-3 flex h-[64px] w-full items-center justify-center">
                  <svg width="64" height="64" viewBox="0 0 64 64">
                    <line x1="32" y1="2" x2="32" y2="62" stroke="rgba(148,163,184,0.22)" strokeDasharray="2 2" strokeWidth="1" />
                    <line x1="2" y1="32" x2="62" y2="32" stroke="rgba(148,163,184,0.22)" strokeDasharray="2 2" strokeWidth="1" />
                    {isRound ? (
                      <circle
                        cx="32"
                        cy="32"
                        r={px / 2}
                        fill="rgba(249,115,22,0.22)"
                        stroke="#F97316"
                        strokeWidth="1.8"
                      />
                    ) : (
                      <rect
                        x={32 - px / 2}
                        y={32 - px / 2}
                        width={px}
                        height={px}
                        rx="2"
                        fill="rgba(249,115,22,0.18)"
                        stroke="#F97316"
                        strokeWidth="1.8"
                      />
                    )}
                  </svg>
                </div>

                <div className="w-full space-y-0.5 border-t border-white/[0.08] pt-2 text-[10.5px]">
                  <div className="num font-semibold text-[#F8FAFC]">{stage.dimensiLabel}</div>
                  <div className="num text-[10px] text-[#94A3B8]">{fmt(stage.areaMm2)} mm²</div>
                  <div className="num text-[10px] text-[#94A3B8]">
                    {stage.reduksiPersen > 0 ? `−${fmt(stage.reduksiPersen, 1)}%` : 'Umpan Awal'} · {fmt(stage.kecepatanLiveMs, 2)} m/s
                  </div>
                  {stage.dayaLiveMw > 0 && (
                    <div className="num text-[10px] font-medium text-[#F97316]">
                      {fmt(stage.dayaLiveMw, 2)} MW
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
});

/** Seksi kurva suhu billet real-time terisolasi agar tabel & bar chart lain tidak re-render 6,25 Hz. */
const LiveTemperatureCurveSection = memo(function LiveTemperatureCurveSection({ params, metrics }) {
  const liveTelemetry = useSimulationTelemetry(params, metrics);
  const profilSuhuIndexed = useMemo(
    () => metrics.profilSuhu.map((pt, idx) => ({ ...pt, idx })),
    [metrics.profilSuhu],
  );

  return (
    <section className="cad-panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Thermometer size={15} className="text-[#F97316]" />
          <div>
            <h2 className="text-[13.5px] font-semibold text-[#F8FAFC]">
              Kurva Profil &amp; Penurunan Suhu Billet Sepanjang Lini Produksi
            </h2>
            <p className="text-[11px] text-[#94A3B8]">
              Batas kritis austenisasi (Ac3 ≈ 850 °C) ditandai garis putus-putus horizontal.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="num inline-flex items-center gap-1.5 rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/65 px-2 py-0.5 text-[11px] font-medium text-[#F8FAFC]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F97316]" />
            <span>
              Billet: {liveTelemetry.zoneKode}
              {liveTelemetry.stageSubLabel ? ` · ${liveTelemetry.stageSubLabel}` : ''} · {fmt(liveTelemetry.tempC)} °C
            </span>
          </span>
          <span className="num rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 px-2 py-0.5 text-[11px] font-semibold text-[#FDBA74]">
            Setpoint Furnace: {fmt(params.suhuFurnace)} °C
          </span>
        </div>
      </div>

      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={profilSuhuIndexed} margin={{ top: 14, right: 20, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#F97316" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#F97316" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
            <XAxis
              type="number"
              dataKey="idx"
              domain={[0, 6]}
              ticks={[0, 1, 2, 3, 4, 5, 6]}
              tickFormatter={(i) => profilSuhuIndexed[i]?.singkat ?? ''}
              tick={{ fontSize: 11, fill: '#94A3B8' }}
              stroke="rgba(255,255,255,0.12)"
            />
            <YAxis domain={[0, 1350]} tick={{ fontSize: 11, fill: '#94A3B8', fontFamily: 'JetBrains Mono' }} stroke="rgba(255,255,255,0.12)" unit="°C" width={54} />
            <Tooltip content={<TempTooltip />} />
            <ReferenceLine
              y={850}
              stroke="#F59E0B"
              strokeDasharray="4 4"
              label={{ value: 'Ac3 ≈ 850 °C', position: 'insideTopRight', fontSize: 10, fill: '#FBBF24', fontFamily: 'JetBrains Mono' }}
            />
            <ReferenceLine
              x={liveTelemetry.chartX}
              stroke="#F97316"
              strokeWidth={1.1}
              strokeDasharray="3 3"
            />
            <Area
              type="monotone"
              dataKey="suhu"
              stroke="#F97316"
              strokeWidth={2.2}
              fill="url(#tempFill)"
              dot={{ r: 3.5, fill: '#F97316', stroke: '#0B0F19', strokeWidth: 1.5 }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
            <ReferenceDot
              x={liveTelemetry.chartX}
              y={liveTelemetry.tempC}
              r={5}
              fill="#FF5A1F"
              stroke="#FFFFFF"
              strokeWidth={2}
              isFront
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
});

export default function NeracaPage({ params, metrics }) {
  const { massa, energi, listrik, energyBalance } = metrics;
  const totalLossKg = massa.millScale + massa.cropEnd;
  const totalLossPct = (PLANT_DESIGN_BASIS.fraksiMassa.millScale + PLANT_DESIGN_BASIS.fraksiMassa.cropEnd) * 100;

  return (
    <div className="flex flex-col gap-5">
      {/* 1. 4 Kartu KPI Utama */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={Weight} label="Total Massa Masuk" value={fmt(massa.mIn)} unit="kg/jam" accent="cool">
          <div className="flex justify-between">
            <span>Laju umpan billet</span>
            <span className="num font-medium text-[#F8FAFC]">{fmt(params.kapasitasTonJam, 0)} ton/jam</span>
          </div>
          <div className="flex justify-between">
            <span>Basis tahunan (7.500 jam)</span>
            <span className="num font-medium text-[#F8FAFC]">{fmt(params.kapasitasTonJam * 7500)} t/th</span>
          </div>
        </KpiCard>

        <KpiCard icon={PackageCheck} label="Produk Jadi (Yield 96%)" value={fmt(massa.mOut)} unit="kg/jam" accent="hot">
          <div className="flex justify-between">
            <span>Laju produk</span>
            <span className="num font-medium text-[#F8FAFC]">{fmt(massa.produkTonJam, 2)} ton/jam</span>
          </div>
          <div className="flex justify-between">
            <span>Produksi tahunan</span>
            <span className="num font-medium text-[#F97316]">{fmt(massa.produksiTahunan)} ton/th</span>
          </div>
        </KpiCard>

        <KpiCard icon={Scissors} label="Total Loss (Scale + Scrap)" value={fmt(totalLossKg)} unit="kg/jam" accent="warn">
          <div className="flex justify-between">
            <span>Mill Scale (1,8%)</span>
            <span className="num font-medium text-[#F8FAFC]">{fmt(massa.millScale)} kg/jam</span>
          </div>
          <div className="flex justify-between">
            <span>Crop End Scrap (2,2%)</span>
            <span className="num font-medium text-[#F8FAFC]">{fmt(massa.cropEnd)} kg/jam</span>
          </div>
        </KpiCard>

        <KpiCard
          icon={Gauge}
          label="Efisiensi Termal & Yield"
          value={`${fmt(PLANT_DESIGN_BASIS.efisiensiFurnace * 100)}% / ${fmt(PLANT_DESIGN_BASIS.fraksiMassa.produk * 100)}%`}
          unit=""
          accent="cool"
        >
          <div className="flex justify-between">
            <span>Intensitas gas alam</span>
            <span className="num font-medium text-[#F8FAFC]">{fmt(energi.intensitasTermalGjPerTon, 2)} GJ/ton</span>
          </div>
          <div className="flex justify-between">
            <span>Intensitas listrik</span>
            <span className="num font-medium text-[#38BDF8]">{fmt(energi.intensitasListrikKwhPerTon, 1)} kWh/ton</span>
          </div>
        </KpiCard>
      </section>

      {/* 2. Tabel Neraca Massa per Aliran (S-01 s.d. S-10) */}
      <section className="cad-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
              <Scale size={16} strokeWidth={1.9} />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold text-[#F8FAFC]">
                Neraca Massa per Aliran (S-01 s.d. S-10)
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Seluruh angka sinkron real-time dengan slider 3D Plant · basis umpan{' '}
                <span className="num font-semibold text-[#F8FAFC]">{fmt(massa.mIn)} kg/jam</span> pada{' '}
                <span className="num font-semibold text-[#F97316]">{fmt(params.suhuFurnace)} °C</span>
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <CheckCircle2 size={14} />
            <span>Neraca Baja Setimbang 100,0%</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#0B0F19]/65 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                <th className="px-5 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Nama Aliran</th>
                <th className="px-4 py-2.5">Fase / Material</th>
                <th className="px-4 py-2.5 text-right">Laju Massa (kg/jam)</th>
                <th className="px-4 py-2.5 text-right">Suhu (°C)</th>
                <th className="min-w-[180px] px-5 py-2.5">Proporsi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {metrics.streams.map((s) => (
                <tr key={s.kode} className="transition-colors hover:bg-white/[0.03]">
                  <td className="px-5 py-2.5">
                    <span
                      className={`num inline-flex rounded-[4px] border px-2 py-0.5 text-xs font-bold ${
                        STREAM_BADGE[s.kategori] ?? STREAM_BADGE.flue
                      }`}
                    >
                      {s.kode}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-[#F8FAFC]">{s.nama}</div>
                    <div className="text-[11px] text-[#94A3B8]">
                      {s.dari} → {s.ke}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs font-medium text-[#CBD5E1]">{s.fase}</td>
                  <td className="num px-4 py-2.5 text-right font-semibold text-[#F8FAFC]">
                    {fmt(s.lajuMassaKgJam, 0)}
                  </td>
                  <td className="num px-4 py-2.5 text-right font-semibold">
                    <span className={s.suhuC >= 500 ? 'text-[#F97316]' : 'text-[#38BDF8]'}>
                      {fmt(s.suhuC, 0)} °C
                    </span>
                  </td>
                  <td className="px-5 py-2.5">
                    {s.proporsiPersen != null ? (
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-[#F97316] transition-all"
                            style={{ width: `${Math.max(2.5, Math.min(100, s.proporsiPersen))}%` }}
                          />
                        </div>
                        <span className="num w-12 text-right text-xs font-semibold text-[#F8FAFC]">
                          {fmt(s.proporsiPersen, 1)}%
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-white/[0.08] bg-[#1E293B]/75 px-2 py-0.5 text-[11px] font-medium text-[#94A3B8]">
                          Aliran Utilitas
                        </span>
                        <span className="num text-[11px] text-[#94A3B8]">non-baja</span>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-white/[0.1] bg-[#0B0F19]/75 text-xs font-semibold text-[#F8FAFC]">
                <td colSpan={3} className="px-5 py-3">
                  Verifikasi Neraca Massa Baja: Masuk (S-01) = Produk (S-10) + Mill Scale (S-06) + Crop End (S-08)
                </td>
                <td className="num px-4 py-3 text-right text-[#F8FAFC]">
                  {fmt(massa.mIn)} = {fmt(massa.mOut + totalLossKg)}
                </td>
                <td className="num px-4 py-3 text-right text-emerald-400">Δm = 0</td>
                <td className="num px-5 py-3 text-right text-[#F97316]">
                  96,0% + {fmt(totalLossPct, 1)}% = 100,0%
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 3. Neraca Energi Total (Input vs Output & Rugi-Rugi) */}
      <section className="cad-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
              <Flame size={16} strokeWidth={1.9} />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold text-[#F8FAFC]">
                Neraca Energi Total (Input vs Output &amp; Rugi-Rugi)
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Perbandingan energi kimia gas alam + energi listrik motor terhadap panas produk, rugi tungku, dan pelepasan panas proses
              </p>
            </div>
          </div>

          <div className="num flex items-center gap-2 text-xs">
            <span className="rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/65 px-3 py-1 font-semibold text-[#94A3B8]">
              Total Input:{' '}
              <span className="text-[#F8FAFC]">{fmt(energyBalance.totalInputMw, 2)} MW</span> (
              {fmt(energyBalance.totalInputGjJam, 2)} GJ/jam)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-white/[0.08] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {/* Kolom Kiri (5 kol): Input Energi */}
          <div className="p-5 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap size={15} className="text-[#F97316]" />
                <h3 className="text-sm font-semibold text-[#F8FAFC]">Input Energi</h3>
              </div>
              <span className="num text-xs font-semibold text-[#94A3B8]">
                {fmt(energyBalance.totalInputMw, 2)} MW (100%)
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {energyBalance.inputs.map((inp) => (
                <div key={inp.komponen} className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/60 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          inp.kategori === 'Termal'
                            ? 'bg-[#F97316]/18 text-[#FDBA74]'
                            : 'bg-[#38BDF8]/18 text-[#7DD3FC]'
                        }`}
                      >
                        {inp.kategori}
                      </span>
                      <div className="mt-1 text-sm font-semibold text-[#F8FAFC]">{inp.komponen}</div>
                    </div>
                    <div className="num text-right">
                      <div className="text-base font-bold text-[#F8FAFC]">{fmt(inp.mw, 2)} MW</div>
                      <div className="text-[11px] text-[#94A3B8]">{fmt(inp.gjJam, 2)} GJ/jam</div>
                    </div>
                  </div>
                  <div className="mt-2 rounded-[4px] border border-white/[0.07] bg-[#111827]/90 px-2.5 py-1.5 font-mono text-[11px] text-[#CBD5E1]">
                    {inp.rumus}
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${
                          inp.kategori === 'Termal' ? 'bg-[#F97316]' : 'bg-[#38BDF8]'
                        }`}
                        style={{ width: `${inp.persen}%` }}
                      />
                    </div>
                    <span className="num text-xs font-semibold text-[#CBD5E1]">
                      {fmt(inp.persen, 1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-[6px] border border-[#F97316]/35 bg-[#0B0F19] p-4 text-white">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>TOTAL ENERGI MASUK (E_in)</span>
                <span className="num font-semibold text-[#F97316]">100,0%</span>
              </div>
              <div className="num mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-[#F8FAFC]">{fmt(energyBalance.totalInputMw, 2)} MW</span>
                <span className="text-xs text-[#94A3B8]">{fmt(energyBalance.totalInputGjJam, 2)} GJ/jam</span>
              </div>
            </div>
          </div>

          {/* Kolom Kanan (7 kol): Output & Rugi-Rugi Energi */}
          <div className="p-5 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame size={15} className="text-[#F97316]" />
                <h3 className="text-sm font-semibold text-[#F8FAFC]">Output &amp; Rugi-Rugi Energi</h3>
              </div>
              <span className="num text-xs font-semibold text-[#94A3B8]">
                {fmt(energyBalance.totalOutputMw, 2)} MW (100%)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    <th className="pb-2.5 pr-3">Komponen &amp; Rumus Fisika</th>
                    <th className="px-2 pb-2.5 text-right">MW</th>
                    <th className="px-2 pb-2.5 text-right">GJ/jam</th>
                    <th className="w-28 pb-2.5 pl-3 text-right">Porsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {energyBalance.outputs.map((out) => (
                    <tr key={out.komponen} className="hover:bg-white/[0.03]">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#F8FAFC]">{out.komponen}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#94A3B8]">{out.rumus}</div>
                      </td>
                      <td className="num whitespace-nowrap px-2 py-2.5 text-right font-semibold text-[#F8FAFC]">
                        {fmt(out.mw, 2)}
                      </td>
                      <td className="num whitespace-nowrap px-2 py-2.5 text-right text-[#94A3B8]">
                        {fmt(out.gjJam, 2)}
                      </td>
                      <td className="py-2.5 pl-3">
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full rounded-full ${
                                out.kategori === 'Mekanik'
                                  ? 'bg-[#38BDF8]'
                                  : out.kategori === 'Pendinginan'
                                    ? 'bg-[#F97316]'
                                    : 'bg-amber-400'
                              }`}
                              style={{ width: `${Math.max(3, out.persen)}%` }}
                            />
                          </div>
                          <span className="num w-10 text-right font-semibold text-[#F8FAFC]">
                            {fmt(out.persen, 1)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-white/[0.1] bg-[#0B0F19]/70 font-semibold text-[#F8FAFC]">
                    <td className="py-2.5 pr-3">Total Output &amp; Rugi-Rugi Energi (E_out)</td>
                    <td className="num px-2 py-2.5 text-right">{fmt(energyBalance.totalOutputMw, 2)}</td>
                    <td className="num px-2 py-2.5 text-right">{fmt(energyBalance.totalOutputGjJam, 2)}</td>
                    <td className="num py-2.5 pl-3 text-right text-emerald-400">100,0%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Grafik Interaktif: Kurva Penurunan Suhu Billet */}
      <LiveTemperatureCurveSection params={params} metrics={metrics} />

      {/* 5. Bar Chart Distribusi Beban Listrik & Pelepasan Panas */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="cad-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-[13.5px] font-semibold text-[#F8FAFC]">Distribusi Beban Daya Listrik per Peralatan (MW)</h2>
              <p className="text-[11px] text-[#94A3B8]">
                Total beban listrik aktif: <span className="num font-semibold text-[#38BDF8]">{fmt(listrik.pElecMw, 2)} MW</span>
              </p>
            </div>
            <Zap size={15} className="text-[#38BDF8]" />
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.bebanListrikPerAlat} layout="vertical" margin={{ top: 4, right: 52, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10.5, fill: '#94A3B8', fontFamily: 'JetBrains Mono' }} stroke="rgba(255,255,255,0.12)" unit=" MW" />
                <YAxis type="category" dataKey="nama" width={145} tick={{ fontSize: 11, fill: '#E2E8F0' }} stroke="rgba(255,255,255,0.12)" />
                <Tooltip content={<PowerTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="mw" fill="#38BDF8" radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="mw" position="right" formatter={(v) => `${fmt(v, 2)} MW`} style={{ fontSize: 10.5, fill: '#E2E8F0', fontFamily: 'JetBrains Mono' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cad-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-[13.5px] font-semibold text-[#F8FAFC]">Distribusi Pelepasan Panas per Area (MW)</h2>
              <p className="text-[11px] text-[#94A3B8]">
                Total kalor bahan bakar (Q_fuel): <span className="num font-semibold text-[#F97316]">{fmt(energi.qFuelMw, 2)} MW</span>
              </p>
            </div>
            <Flame size={15} className="text-[#F97316]" />
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.panasDilepas} layout="vertical" margin={{ top: 4, right: 52, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10.5, fill: '#94A3B8', fontFamily: 'JetBrains Mono' }} stroke="rgba(255,255,255,0.12)" unit=" MW" />
                <YAxis type="category" dataKey="area" width={145} tick={{ fontSize: 11, fill: '#E2E8F0' }} stroke="rgba(255,255,255,0.12)" />
                <Tooltip content={<PowerTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="mw" fill="#F97316" radius={[0, 3, 3, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="mw" position="right" formatter={(v) => `${fmt(v, 2)} MW`} style={{ fontSize: 10.5, fill: '#FDBA74', fontFamily: 'JetBrains Mono' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* 6. Diagram Penampang Reduksi Billet */}
      <BilletReductionDiagram params={params} metrics={metrics} />

      {/* Ringkasan Basis Efisiensi */}
      <div className="cad-panel num flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[11px] text-[#94A3B8]">
        <span>
          Basis: c_p = {fmt(PLANT_DESIGN_BASIS.cpBajaKjKgK, 2)} kJ/kg·K · η_furnace = {fmt(PLANT_DESIGN_BASIS.efisiensiFurnace * 100)}% · LHV = {fmt(PLANT_DESIGN_BASIS.lhvGasAlamMjNm3, 1)} MJ/Nm³ · Q_cool = {fmt(energi.qCoolMw, 2)} MW
        </span>
        <span className="font-semibold text-[#F8FAFC]">
          Total Energi Masuk (Termal + Listrik): {fmt(energi.totalInputMw, 2)} MW ({fmt(energi.totalInputMw * 3.6, 2)} GJ/jam)
        </span>
      </div>
    </div>
  );
}
