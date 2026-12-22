import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Flame,
  Info,
  Layers,
  Network,
  Thermometer,
  Weight,
} from 'lucide-react';
import { useSimulationTelemetry } from '../simulation/simulationStore';
import { fmt } from '../utils/format';

const STREAM_STYLE = {
  baja: {
    stroke: '#F97316',
    bg: 'rgba(249, 115, 22, 0.16)',
    border: 'rgba(249, 115, 22, 0.45)',
    text: '#FDBA74',
    label: 'Aliran Utama Baja',
  },
  air: {
    stroke: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.45)',
    text: '#7DD3FC',
    label: 'Utilitas Air Pendingin',
  },
  gas: {
    stroke: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.45)',
    text: '#FCD34D',
    label: 'Bahan Bakar Gas Alam',
  },
  flue: {
    stroke: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.35)',
    text: '#CBD5E1',
    label: 'Gas Buang (Flue Gas)',
  },
  loss: {
    stroke: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.15)',
    border: 'rgba(239, 68, 68, 0.45)',
    text: '#FCA5A5',
    label: 'Kehilangan Massa (Loss)',
  },
};

function StreamTag({ x, y, code, kategori, active, onSelect, onHover }) {
  const st = STREAM_STYLE[kategori];
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onClick={() => onSelect({ type: 'stream', id: code })}
      onMouseEnter={() => onHover({ type: 'stream', id: code })}
      onMouseLeave={() => onHover(null)}
    >
      <rect
        x={-22}
        y={-11}
        width={44}
        height={22}
        rx={11}
        fill={active ? st.stroke : '#0F172A'}
        stroke={st.stroke}
        strokeWidth={active ? 2 : 1.4}
      />
      <text
        x={0}
        y={4}
        textAnchor="middle"
        fontSize={10.5}
        fontWeight={700}
        fontFamily="JetBrains Mono, monospace"
        fill={active ? '#0B0F19' : st.text}
        style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
      >
        {code}
      </text>
    </g>
  );
}

export default function PfdPage({
  params,
  metrics,
  isRunning = true,
  speedMultiplier = 1,
}) {
  const [selected, setSelected] = useState({ type: 'stream', id: 'S-04' });
  const [hovered, setHovered] = useState(null);
  const liveTelemetry = useSimulationTelemetry(params, metrics);

  const flowLineStyle = useMemo(
    () => ({
      animationPlayState: isRunning ? 'running' : 'paused',
      animationDuration: `${(1.1 / Math.max(0.25, speedMultiplier)).toFixed(2)}s`,
    }),
    [isRunning, speedMultiplier],
  );

  const flowSlowStyle = useMemo(
    () => ({
      animationPlayState: isRunning ? 'running' : 'paused',
      animationDuration: `${(1.8 / Math.max(0.25, speedMultiplier)).toFixed(2)}s`,
    }),
    [isRunning, speedMultiplier],
  );

  const streamsByCode = useMemo(
    () => Object.fromEntries(metrics.streams.map((s) => [s.kode, s])),
    [metrics.streams],
  );

  const units = useMemo(() => {
    const { massa, energi, listrik, panasDilepas } = metrics;
    const Tf = params.suhuFurnace;
    return {
      'CR-101': {
        kode: 'CR-101',
        nama: 'Billet Yard & Overhead Crane',
        fase: 'Padat · Billet Baja AISI 1045 (150×150 mm)',
        lajuMassaKgJam: massa.mIn,
        suhuC: 30,
        keterangan: `Pengumpanan billet dingin ke furnace · beban crane & conveyor ${fmt(listrik.pCraneKw)} kW (±${fmt(massa.billetPerJam, 1)} billet/jam).`,
        aliranTerkait: ['S-01'],
      },
      'RF-102': {
        kode: 'RF-102',
        nama: 'Walking-Beam Reheating Furnace',
        fase: 'Termal · Pemanasan Austenisasi (η 60%)',
        lajuMassaKgJam: massa.mIn,
        suhuC: Tf,
        keterangan: `Q_steel ${fmt(energi.qSteelKw)} kW (${fmt(energi.qSteelMw, 2)} MW) · Q_fuel ${fmt(energi.qFuelGjJam, 2)} GJ/jam (${fmt(energi.gasNm3Jam)} Nm³/jam).`,
        aliranTerkait: ['S-01', 'S-02', 'S-03', 'S-04'],
      },
      'DS-201': {
        kode: 'DS-201',
        nama: 'High-Pressure Water Descaler',
        fase: 'Semprotan Air 180 bar + Baja Pijar',
        lajuMassaKgJam: massa.mIn - massa.millScale,
        suhuC: Tf - 60,
        keterangan: `Mengupas mill scale ${fmt(massa.millScale)} kg/jam (1,8%) dengan penurunan suhu permukaan −60 °C.`,
        aliranTerkait: ['S-04', 'S-05', 'S-06', 'S-07'],
      },
      MILL: {
        kode: 'RM-202 · CS-204 · FM-203',
        nama: '7-Stand Rolling Mill (R1–R3, Crop Shear, F1–F4)',
        fase: 'Deformasi Plastis Panas · 7 Stand Kontinu',
        lajuMassaKgJam: massa.mOut,
        suhuC: Tf - 280,
        keterangan: `Kecepatan keluar F4 ${fmt(params.kecepatanRolling, 1)} m/s · motor rolling ${fmt(listrik.pRollingKw / 1000, 2)} MW · crop scrap ${fmt(massa.cropEnd)} kg/jam.`,
        aliranTerkait: ['S-07', 'S-08', 'S-09', 'S-05'],
      },
      'CB-301': {
        kode: 'CB-301 · SH-302',
        nama: 'Walking-Beam Cooling Bed & Cold Shear',
        fase: 'Pendinginan Quench + Konveksi Udara',
        lajuMassaKgJam: massa.mOut,
        suhuC: 180,
        keterangan: `Porsi area cooling ${fmt(panasDilepas[3].mw, 2)} MW (70% Q_steel; Q_cool bersih ${fmt(energi.qCoolMw, 2)} MW) lalu pemotongan panjang standar 12 m.`,
        aliranTerkait: ['S-09', 'S-10', 'S-05'],
      },
      'BD-303': {
        kode: 'BD-303 · CR-304',
        nama: 'Automatic Bundling & Gudang HRM',
        fase: 'Padat · Produk Jadi (Yield 96%)',
        lajuMassaKgJam: massa.mOut,
        suhuC: 45,
        keterangan: `Produksi tahunan ${fmt(massa.produksiTahunan)} ton/tahun (${fmt(massa.persenKapasitasDesain, 1)}% kapasitas desain 300.000 t/th).`,
        aliranTerkait: ['S-10'],
      },
      GAS: {
        kode: 'UT-GAS',
        nama: 'Stasiun Suplai Gas Alam',
        fase: 'Gas · Natural Gas (LHV 37,2 MJ/Nm³)',
        lajuMassaKgJam: streamsByCode['S-02'].lajuMassaKgJam,
        suhuC: 30,
        keterangan: `Laju volumetrik ${fmt(energi.gasNm3Jam)} Nm³/jam · energi kimia Q_fuel ${fmt(energi.qFuelMw, 2)} MW (${fmt(energi.qFuelGjJam, 2)} GJ/jam).`,
        aliranTerkait: ['S-02'],
      },
      'RC-103': {
        kode: 'RC-103',
        nama: 'Metallic Recuperator & Cerobong',
        fase: 'Gas Buang · Pemulihan Panas Udara Bakar',
        lajuMassaKgJam: streamsByCode['S-03'].lajuMassaKgJam,
        suhuC: 420,
        keterangan: `Rugi panas flue gas ${fmt(panasDilepas[0].mw, 2)} MW (30% Q_fuel) · pemanasan udara bakar ±400 °C.`,
        aliranTerkait: ['S-03'],
      },
      'WP-401': {
        kode: 'WP-401',
        nama: 'Tangki Air, Scale Pit & Pompa Descaler',
        fase: 'Cair · Sirkulasi & Pompa HP 180 bar',
        lajuMassaKgJam: streamsByCode['S-05'].lajuMassaKgJam,
        suhuC: 32,
        keterangan: `Daya stasiun pompa & cooling ${fmt(listrik.pPompaKw)} kW · menampung mill scale ${fmt(massa.millScale)} kg/jam (daur ulang air >95%).`,
        aliranTerkait: ['S-05', 'S-06'],
      },
      'CT-402': {
        kode: 'CT-402',
        nama: 'Induced-Draft Cooling Tower (2 Sel)',
        fase: 'Cair / Uap · Sirkulasi Air Pendingin Tertutup',
        lajuMassaKgJam: streamsByCode['S-05'].lajuMassaKgJam,
        suhuC: 32,
        keterangan: `2 Sel Induced-Draft (450 m³/jam, 160 kW) membuang panas air balik Quench Box & Rolling Mill (Q_cool = ${fmt(energi.qCoolMw, 2)} MW).`,
        aliranTerkait: ['S-05'],
      },
    };
  }, [params, metrics, streamsByCode]);

  const active = hovered ?? selected;
  const activeStream = active?.type === 'stream' ? streamsByCode[active.id] : null;
  const activeUnit = active?.type === 'unit' ? units[active.id] : null;

  const isStreamActive = (code) => active?.type === 'stream' && active.id === code;
  const isUnitActive = (id) => active?.type === 'unit' && active.id === id;

  // Mapping live billet unit highlight
  const liveBlockId =
    liveTelemetry.pfdUnitId === 'RM-202' || liveTelemetry.pfdUnitId === 'FM-203'
      ? 'MILL'
      : liveTelemetry.pfdUnitId;

  const streamHandlers = (code) => ({
    onClick: () => setSelected({ type: 'stream', id: code }),
    onMouseEnter: () => setHovered({ type: 'stream', id: code }),
    onMouseLeave: () => setHovered(null),
  });

  const unitHandlers = (id) => ({
    onClick: () => setSelected({ type: 'unit', id }),
    onMouseEnter: () => setHovered({ type: 'unit', id }),
    onMouseLeave: () => setHovered(null),
  });

  const Tf = params.suhuFurnace;

  return (
    <div className="flex flex-col gap-4">
      <section className="cad-panel overflow-hidden">
        {/* Header PFD dengan Parameter Pills + Indikator Billet Live */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
              <Network size={17} strokeWidth={1.9} />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold text-[#F8FAFC]">
                Process Flow Diagram (PFD) — HRM-STEEL 300.000 Ton/Tahun
              </h1>
              <p className="text-xs text-[#94A3B8]">
                Arahkan kursor (hover) atau klik blok peralatan / nomor aliran{' '}
                <span className="num font-semibold text-[#F8FAFC]">S-01 s.d. S-10</span> untuk inspeksi real-time.
              </p>
            </div>
          </div>

          <div className="num flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 px-2.5 py-1 text-[11px] font-semibold text-[#FDBA74]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F97316]" />
              <span>
                Billet: {liveTelemetry.zoneKode} · {liveTelemetry.stageSubLabel || liveTelemetry.zoneName} ({fmt(liveTelemetry.tempC)} °C)
              </span>
            </span>
            <span className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2.5 py-1 text-[#94A3B8]">
              Kapasitas <b className="text-[#F8FAFC]">{fmt(params.kapasitasTonJam)} t/jam</b>
            </span>
            <span className="rounded-[4px] border border-[#F97316]/35 bg-[#F97316]/12 px-2.5 py-1 text-[#FDBA74]">
              Furnace <b>{fmt(Tf)} °C</b>
            </span>
            <span className="rounded-[4px] border border-white/[0.08] bg-[#0B0F19]/65 px-2.5 py-1 text-[#94A3B8]">
              Rolling <b className="text-[#38BDF8]">{fmt(params.kecepatanRolling, 1)} m/s</b>
            </span>
          </div>
        </div>

        {/* Legenda Warna Aliran */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0B0F19]/60 px-5 py-2 text-xs text-[#94A3B8]">
          <div className="flex flex-wrap items-center gap-5">
            <span className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-6 bg-[#F97316]" /> Aliran Utama Baja
            </span>
            <span className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-6 bg-[#38BDF8]" /> Utilitas Air Pendingin
            </span>
            <span className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-6 bg-[#F59E0B]" /> Gas Alam Bahan Bakar
            </span>
            <span className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-6 border-t-2 border-dashed border-[#94A3B8]" /> Flue Gas &amp; Loss (Scale / Scrap)
            </span>
          </div>
          <span className="text-[11px] text-[#64748B]">
            Blueprint 2D Interaktif · Sinkron Simulasi &amp; Slider 3D Plant
          </span>
        </div>

        {/* Kanvas Blueprint SVG 2D Dark SCADA */}
        <div className="pfd-blueprint relative overflow-x-auto px-3 py-4">
          <svg
            viewBox="0 0 1240 530"
            className="mx-auto block h-auto w-full min-w-[920px] max-w-[1360px] select-none"
            role="img"
            aria-label="Process Flow Diagram Pabrik Hot Rolling Mill HRM-STEEL"
          >
            <defs>
              <marker id="arr-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#F97316" />
              </marker>
              <marker id="arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
              </marker>
              <marker id="arr-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#F59E0B" />
              </marker>
              <marker id="arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
              </marker>
              <marker id="arr-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#EF4444" />
              </marker>
            </defs>

            {/* Judul Gambar Teknik */}
            <g transform="translate(24, 24)">
              <text x={0} y={0} fontSize={10} fontWeight={700} fill="#64748B" letterSpacing="1.2" fontFamily="JetBrains Mono, monospace">
                DWG NO. HRM-PFD-001 · REV 3 · SATUAN SI (KG/JAM, °C)
              </text>
            </g>

            {/* Garis Aliran Interaktif (Hover + Click) */}
            <g className="cursor-pointer" {...streamHandlers('S-01')}>
              <path d="M 172 290 L 222 290" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 172 290 L 222 290" fill="none" stroke="#F97316" strokeWidth={isStreamActive('S-01') ? 4.2 : 3} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-orange)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-02')}>
              <path d="M 262 110 L 262 230" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 262 110 L 262 230" fill="none" stroke="#F59E0B" strokeWidth={isStreamActive('S-02') ? 3.8 : 2.5} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-amber)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-03')}>
              <path d="M 348 234 L 348 166 L 425 166 L 425 114" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 348 234 L 348 166 L 425 166 L 425 114" fill="none" stroke="#94A3B8" strokeWidth={isStreamActive('S-03') ? 3.6 : 2.3} className="pfd-flow-line-slow" style={flowSlowStyle} markerEnd="url(#arr-slate)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-04')}>
              <path d="M 384 290 L 438 290" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 384 290 L 438 290" fill="none" stroke="#F97316" strokeWidth={isStreamActive('S-04') ? 4.2 : 3} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-orange)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-05')}>
              <path d="M 610 112 L 610 166 L 504 166 L 504 238 M 610 166 L 962 166 L 962 234 M 962 112 L 962 166 M 731 166 L 731 230" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 610 112 L 610 166 L 504 166 L 504 238" fill="none" stroke="#38BDF8" strokeWidth={isStreamActive('S-05') ? 3.8 : 2.5} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-blue)" />
              <path d="M 962 112 L 962 234" fill="none" stroke="#38BDF8" strokeWidth={isStreamActive('S-05') ? 3.8 : 2.5} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-blue)" />
              <path d="M 610 166 L 962 166 M 731 166 L 731 230" fill="none" stroke="#38BDF8" strokeWidth={isStreamActive('S-05') ? 3.8 : 2.5} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-blue)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-06')}>
              <path d="M 504 338 L 504 428" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 504 338 L 504 428" fill="none" stroke="#EF4444" strokeWidth={isStreamActive('S-06') ? 3.4 : 2.1} className="pfd-flow-line-slow" style={flowSlowStyle} markerEnd="url(#arr-red)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-07')}>
              <path d="M 566 290 L 620 290" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 566 290 L 620 290" fill="none" stroke="#F97316" strokeWidth={isStreamActive('S-07') ? 4.2 : 3} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-orange)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-08')}>
              <path d="M 731 346 L 731 428" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 731 346 L 731 428" fill="none" stroke="#EF4444" strokeWidth={isStreamActive('S-08') ? 3.4 : 2.1} className="pfd-flow-line-slow" style={flowSlowStyle} markerEnd="url(#arr-red)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-09')}>
              <path d="M 838 290 L 890 290" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 838 290 L 890 290" fill="none" stroke="#F97316" strokeWidth={isStreamActive('S-09') ? 4.2 : 3} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-orange)" />
            </g>

            <g className="cursor-pointer" {...streamHandlers('S-10')}>
              <path d="M 1034 290 L 1086 290" fill="none" stroke="transparent" strokeWidth={18} />
              <path d="M 1034 290 L 1086 290" fill="none" stroke="#F97316" strokeWidth={isStreamActive('S-10') ? 4.2 : 3} className="pfd-flow-line" style={flowLineStyle} markerEnd="url(#arr-orange)" />
            </g>

            {/* ==================== BARIS UTILITAS ATAS ==================== */}
            {/* GAS ALAM */}
            <g className="cursor-pointer" {...unitHandlers('GAS')}>
              <rect x={194} y={44} width={136} height={66} rx={8} fill={isUnitActive('GAS') ? '#261D0B' : '#111827'} stroke={isUnitActive('GAS') ? '#F59E0B' : 'rgba(245,158,11,0.45)'} strokeWidth={isUnitActive('GAS') ? 2.2 : 1.5} />
              <circle cx={216} cy={68} r={10} fill="rgba(245,158,11,0.16)" stroke="#F59E0B" strokeWidth={1.5} />
              <path d="M 216 62 C 219 67 219 71 216 74 C 213 71 213 67 216 62 Z" fill="#F59E0B" />
              <text x={234} y={65} fontSize={10} fontWeight={700} fill="#FCD34D">GAS ALAM</text>
              <text x={234} y={80} fontSize={11} fontWeight={600} fill="#F8FAFC">Suplai CH₄</text>
              <text x={262} y={99} textAnchor="middle" fontSize={10} fontWeight={600} fill="#CBD5E1" fontFamily="JetBrains Mono, monospace">
                {fmt(metrics.energi.gasNm3Jam)} Nm³/jam
              </text>
            </g>

            {/* RC-103 Recuperator */}
            <g className="cursor-pointer" {...unitHandlers('RC-103')}>
              <rect x={354} y={44} width={142} height={66} rx={8} fill={isUnitActive('RC-103') ? '#1E293B' : '#111827'} stroke={isUnitActive('RC-103') ? '#F8FAFC' : 'rgba(148,163,184,0.35)'} strokeWidth={isUnitActive('RC-103') ? 2.2 : 1.5} />
              <path d="M 372 82 L 372 56 L 380 56 L 380 82" fill="#1E293B" stroke="#94A3B8" strokeWidth={1.4} />
              <path d="M 368 74 L 384 66 L 368 62" fill="none" stroke="#F97316" strokeWidth={1.3} />
              <text x={392} y={64} fontSize={10} fontWeight={700} fill="#94A3B8">RC-103</text>
              <text x={392} y={79} fontSize={11} fontWeight={600} fill="#F8FAFC">Recuperator</text>
              <text x={425} y={99} textAnchor="middle" fontSize={10} fontWeight={600} fill="#CBD5E1" fontFamily="JetBrains Mono, monospace">
                Flue {fmt(metrics.panasDilepas[0].mw, 2)} MW · 420 °C
              </text>
            </g>

            {/* WP-401 Tangki & Pompa */}
            <g className="cursor-pointer" {...unitHandlers('WP-401')}>
              <rect x={534} y={44} width={154} height={66} rx={8} fill={isUnitActive('WP-401') ? '#0D2238' : '#111827'} stroke={isUnitActive('WP-401') ? '#38BDF8' : 'rgba(56,189,248,0.45)'} strokeWidth={isUnitActive('WP-401') ? 2.2 : 1.5} />
              <rect x={548} y={56} width={16} height={24} rx={3} fill="rgba(56,189,248,0.16)" stroke="#38BDF8" strokeWidth={1.4} />
              <circle cx={574} cy={72} r={7} fill="rgba(56,189,248,0.12)" stroke="#38BDF8" strokeWidth={1.4} />
              <text x={590} y={64} fontSize={10} fontWeight={700} fill="#7DD3FC">WP-401</text>
              <text x={590} y={79} fontSize={11} fontWeight={600} fill="#F8FAFC">Tangki &amp; Pompa</text>
              <text x={611} y={99} textAnchor="middle" fontSize={10} fontWeight={600} fill="#38BDF8" fontFamily="JetBrains Mono, monospace">
                180 bar · {fmt(metrics.listrik.pPompaKw)} kW
              </text>
            </g>

            {/* CT-402 Cooling Tower (2 Sel) */}
            <g className="cursor-pointer" {...unitHandlers('CT-402')}>
              <rect x={888} y={44} width={148} height={66} rx={8} fill={isUnitActive('CT-402') ? '#0D2238' : '#111827'} stroke={isUnitActive('CT-402') ? '#38BDF8' : 'rgba(56,189,248,0.45)'} strokeWidth={isUnitActive('CT-402') ? 2.2 : 1.5} />
              <path d="M 904 82 L 908 56 L 924 56 L 928 82 Z" fill="rgba(56,189,248,0.16)" stroke="#38BDF8" strokeWidth={1.4} />
              <line x1={906} y1={70} x2={926} y2={70} stroke="#38BDF8" strokeWidth={1.2} />
              <text x={936} y={64} fontSize={10} fontWeight={700} fill="#7DD3FC">CT-402</text>
              <text x={936} y={79} fontSize={11} fontWeight={600} fill="#F8FAFC">Cooling Tower</text>
              <text x={962} y={99} textAnchor="middle" fontSize={10} fontWeight={600} fill="#38BDF8" fontFamily="JetBrains Mono, monospace">
                2 Sel · 32 °C Sirkulasi
              </text>
            </g>

            {/* ==================== 6 BLOK LINI PROSES UTAMA ==================== */}
            {/* 01 · CR-101 Billet Yard */}
            <g className="cursor-pointer" {...unitHandlers('CR-101')}>
              {liveBlockId === 'CR-101' && (
                <rect x={30} y={234} width={146} height={112} rx={12} fill="none" stroke="#F97316" strokeWidth={2} strokeDasharray="5 3" />
              )}
              <rect x={34} y={238} width={138} height={104} rx={10} fill={isUnitActive('CR-101') || liveBlockId === 'CR-101' ? '#1F1713' : '#111827'} stroke={isUnitActive('CR-101') || liveBlockId === 'CR-101' ? '#F97316' : 'rgba(148,163,184,0.35)'} strokeWidth={isUnitActive('CR-101') ? 2.4 : 1.6} />
              <rect x={34} y={238} width={138} height={24} rx={10} fill={liveBlockId === 'CR-101' ? '#F97316' : '#1E293B'} />
              <rect x={34} y={250} width={138} height={12} fill={liveBlockId === 'CR-101' ? '#F97316' : '#1E293B'} />
              <text x={103} y={254} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">01 · CR-101</text>
              <rect x={68} y={272} width={70} height={7} rx={2} fill="#64748B" />
              <rect x={74} y={281} width={58} height={7} rx={2} fill="#94A3B8" />
              <text x={103} y={307} textAnchor="middle" fontSize={12} fontWeight={700} fill="#F8FAFC">Billet Yard</text>
              <text x={103} y={323} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#CBD5E1" fontFamily="JetBrains Mono, monospace">
                {fmt(metrics.massa.mIn)} kg/jam
              </text>
              <text x={103} y={336} textAnchor="middle" fontSize={10} fill="#94A3B8">30 °C · 150×150 mm</text>
            </g>

            {/* 02 · RF-102 Reheating Furnace */}
            <g className="cursor-pointer" {...unitHandlers('RF-102')}>
              {liveBlockId === 'RF-102' && (
                <rect x={222} y={230} width={166} height={120} rx={12} fill="none" stroke="#F97316" strokeWidth={2} strokeDasharray="5 3" />
              )}
              <rect x={226} y={234} width={158} height={112} rx={10} fill={isUnitActive('RF-102') || liveBlockId === 'RF-102' ? '#24150E' : '#111827'} stroke="#F97316" strokeWidth={isUnitActive('RF-102') ? 2.8 : 1.8} />
              <rect x={226} y={234} width={158} height={24} rx={10} fill="#F97316" />
              <rect x={226} y={246} width={158} height={12} fill="#F97316" />
              <text x={305} y={250} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">02 · RF-102</text>
              <rect x={256} y={268} width={98} height={22} rx={4} fill="rgba(249,115,22,0.16)" stroke="#F97316" strokeWidth={1.4} />
              <path d="M 272 285 Q 277 272 282 285 M 298 285 Q 303 270 308 285 M 324 285 Q 329 272 334 285" fill="none" stroke="#FF5A1F" strokeWidth={1.8} />
              <text x={305} y={308} textAnchor="middle" fontSize={12} fontWeight={700} fill="#F8FAFC">Reheating Furnace</text>
              <text x={305} y={324} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#F97316" fontFamily="JetBrains Mono, monospace">
                {fmt(Tf)} °C · η 60%
              </text>
              <text x={305} y={338} textAnchor="middle" fontSize={10} fill="#94A3B8" fontFamily="JetBrains Mono, monospace">
                Q_fuel {fmt(metrics.energi.qFuelGjJam, 2)} GJ/jam
              </text>
            </g>

            {/* 03 · DS-201 HP Descaler */}
            <g className="cursor-pointer" {...unitHandlers('DS-201')}>
              {liveBlockId === 'DS-201' && (
                <rect x={438} y={238} width={132} height={104} rx={12} fill="none" stroke="#F97316" strokeWidth={2} strokeDasharray="5 3" />
              )}
              <rect x={442} y={242} width={124} height={96} rx={10} fill={isUnitActive('DS-201') ? '#0D2238' : liveBlockId === 'DS-201' ? '#24150E' : '#111827'} stroke={liveBlockId === 'DS-201' ? '#F97316' : '#38BDF8'} strokeWidth={isUnitActive('DS-201') ? 2.5 : 1.7} />
              <rect x={442} y={242} width={124} height={22} rx={10} fill={liveBlockId === 'DS-201' ? '#F97316' : '#0284C7'} />
              <rect x={442} y={252} width={124} height={12} fill={liveBlockId === 'DS-201' ? '#F97316' : '#0284C7'} />
              <text x={504} y={257} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">03 · DS-201</text>
              <path d="M 484 274 L 478 286 M 484 274 L 490 286 M 524 274 L 518 286 M 524 274 L 530 286" stroke="#38BDF8" strokeWidth={1.4} />
              <line x1={470} y1={288} x2={538} y2={288} stroke="#F97316" strokeWidth={2.5} />
              <text x={504} y={306} textAnchor="middle" fontSize={12} fontWeight={700} fill="#F8FAFC">HP Descaler</text>
              <text x={504} y={321} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#38BDF8" fontFamily="JetBrains Mono, monospace">
                180 bar · {fmt(Tf - 60)} °C
              </text>
              <text x={504} y={333} textAnchor="middle" fontSize={9.5} fill="#94A3B8">Scale −1,8%</text>
            </g>

            {/* 04 · RM-202 · CS-204 · FM-203 (7-Stand Rolling Mill) */}
            <g className="cursor-pointer" {...unitHandlers('MILL')}>
              {liveBlockId === 'MILL' && (
                <rect x={620} y={230} width={222} height={120} rx={12} fill="none" stroke="#F97316" strokeWidth={2} strokeDasharray="5 3" />
              )}
              <rect x={624} y={234} width={214} height={112} rx={10} fill={isUnitActive('MILL') || liveBlockId === 'MILL' ? '#24150E' : '#111827'} stroke={isUnitActive('MILL') || liveBlockId === 'MILL' ? '#F97316' : 'rgba(148,163,184,0.38)'} strokeWidth={isUnitActive('MILL') ? 2.6 : 1.7} />
              <rect x={624} y={234} width={214} height={24} rx={10} fill={liveBlockId === 'MILL' ? '#F97316' : '#1E293B'} />
              <rect x={624} y={246} width={214} height={12} fill={liveBlockId === 'MILL' ? '#F97316' : '#1E293B'} />
              <text x={731} y={250} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">04 · RM-202 · CS-204 · FM-203</text>
              {/* 3 Roughing Stands (R1–R3) */}
              {[652, 676, 700].map((cx) => (
                <g key={cx}>
                  <circle cx={cx} cy={272} r={7.5} fill="#1E293B" stroke="#94A3B8" strokeWidth={1.4} />
                  <circle cx={cx} cy={289} r={7.5} fill="#1E293B" stroke="#94A3B8" strokeWidth={1.4} />
                </g>
              ))}
              {/* Rotary Crop Shear */}
              <polygon points="725,268 737,268 731,280" fill="#F97316" />
              <polygon points="725,293 737,293 731,281" fill="#F97316" />
              {/* 4 Finishing Stands (F1–F4) */}
              {[758, 777, 796, 815].map((cx) => (
                <g key={cx}>
                  <circle cx={cx} cy={273} r={6} fill="#334155" stroke="#CBD5E1" strokeWidth={1.3} />
                  <circle cx={cx} cy={288} r={6} fill="#334155" stroke="#CBD5E1" strokeWidth={1.3} />
                </g>
              ))}
              <line x1={638} y1={280.5} x2={826} y2={280.5} stroke="#FF5A1F" strokeWidth={2.2} />
              <text x={731} y={311} textAnchor="middle" fontSize={12} fontWeight={700} fill="#F8FAFC">
                7-Stand Rolling Mill (R1–R3 · F1–F4)
              </text>
              <text x={731} y={326} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#F97316" fontFamily="JetBrains Mono, monospace">
                {fmt(Tf - 150)} → {fmt(Tf - 280)} °C · {fmt(params.kecepatanRolling, 1)} m/s
              </text>
              <text x={731} y={339} textAnchor="middle" fontSize={9.5} fill="#94A3B8" fontFamily="JetBrains Mono, monospace">
                Daya Motor {fmt(metrics.listrik.pRollingKw / 1000, 2)} MW · Crop −2,2%
              </text>
            </g>

            {/* 05 · CB-301 · SH-302 Cooling Bed */}
            <g className="cursor-pointer" {...unitHandlers('CB-301')}>
              {liveBlockId === 'CB-301' && (
                <rect x={890} y={234} width={148} height={112} rx={12} fill="none" stroke="#F97316" strokeWidth={2} strokeDasharray="5 3" />
              )}
              <rect x={894} y={238} width={140} height={104} rx={10} fill={isUnitActive('CB-301') || liveBlockId === 'CB-301' ? '#0D2238' : '#111827'} stroke={isUnitActive('CB-301') || liveBlockId === 'CB-301' ? '#F97316' : 'rgba(56,189,248,0.45)'} strokeWidth={isUnitActive('CB-301') ? 2.5 : 1.6} />
              <rect x={894} y={238} width={140} height={24} rx={10} fill={liveBlockId === 'CB-301' ? '#F97316' : '#1E293B'} />
              <rect x={894} y={250} width={140} height={12} fill={liveBlockId === 'CB-301' ? '#F97316' : '#1E293B'} />
              <text x={964} y={254} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">05 · CB-301 · SH-302</text>
              {[272, 278, 284, 290].map((yPos, idx) => (
                <line
                  key={yPos}
                  x1={916}
                  y1={yPos}
                  x2={1012}
                  y2={yPos}
                  stroke={idx === 0 ? '#FF5A1F' : idx === 1 ? '#F97316' : idx === 2 ? '#38BDF8' : '#64748B'}
                  strokeWidth={2.3}
                />
              ))}
              <text x={964} y={309} textAnchor="middle" fontSize={12} fontWeight={700} fill="#F8FAFC">Cooling Bed</text>
              <text x={964} y={324} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#38BDF8">
                Quench &amp; Udara · 180 °C
              </text>
              <text x={964} y={337} textAnchor="middle" fontSize={9.5} fill="#94A3B8" fontFamily="JetBrains Mono, monospace">
                Lepas {fmt(metrics.panasDilepas[3].mw, 2)} MW
              </text>
            </g>

            {/* 06 · BD-303 Bundling & Gudang HRM */}
            <g className="cursor-pointer" {...unitHandlers('BD-303')}>
              {liveBlockId === 'BD-303' && (
                <rect x={1086} y={234} width={134} height={112} rx={12} fill="none" stroke="#F97316" strokeWidth={2} strokeDasharray="5 3" />
              )}
              <rect x={1090} y={238} width={126} height={104} rx={10} fill={isUnitActive('BD-303') || liveBlockId === 'BD-303' ? '#24150E' : '#111827'} stroke={isUnitActive('BD-303') || liveBlockId === 'BD-303' ? '#F97316' : 'rgba(148,163,184,0.38)'} strokeWidth={isUnitActive('BD-303') ? 2.5 : 1.7} />
              <rect x={1090} y={238} width={126} height={24} rx={10} fill={liveBlockId === 'BD-303' ? '#F97316' : '#1E293B'} />
              <rect x={1090} y={250} width={126} height={12} fill={liveBlockId === 'BD-303' ? '#F97316' : '#1E293B'} />
              <text x={1153} y={254} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF" fontFamily="JetBrains Mono, monospace">06 · BD-303</text>
              <circle cx={1142} cy={280} r={8} fill="#1E293B" stroke="#94A3B8" strokeWidth={1.5} />
              <circle cx={1158} cy={280} r={8} fill="#1E293B" stroke="#94A3B8" strokeWidth={1.5} />
              <circle cx={1150} cy={272} r={8} fill="#334155" stroke="#CBD5E1" strokeWidth={1.5} />
              <text x={1153} y={308} textAnchor="middle" fontSize={12} fontWeight={700} fill="#F8FAFC">Bundling &amp; HRM</text>
              <text x={1153} y={323} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#F97316" fontFamily="JetBrains Mono, monospace">
                {fmt(metrics.massa.mOut)} kg/jam
              </text>
              <text x={1153} y={336} textAnchor="middle" fontSize={9.5} fill="#94A3B8">45 °C · Yield 96%</text>
            </g>

            {/* ==================== BARIS LOSS BAWAH ==================== */}
            {/* MILL SCALE PIT */}
            <g className="cursor-pointer" {...streamHandlers('S-06')}>
              <rect x={442} y={432} width={124} height={62} rx={8} fill={isStreamActive('S-06') ? 'rgba(239,68,68,0.16)' : '#111827'} stroke={isStreamActive('S-06') ? '#EF4444' : 'rgba(239,68,68,0.45)'} strokeWidth={1.5} strokeDasharray="4 3" />
              <text x={504} y={452} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FCA5A5">MILL SCALE PIT</text>
              <text x={504} y={469} textAnchor="middle" fontSize={11} fontWeight={700} fill="#F8FAFC" fontFamily="JetBrains Mono, monospace">
                {fmt(metrics.massa.millScale)} kg/jam
              </text>
              <text x={504} y={484} textAnchor="middle" fontSize={9.5} fill="#94A3B8">Kerak Oksida · 1,8%</text>
            </g>

            {/* CROP END SCRAP */}
            <g className="cursor-pointer" {...streamHandlers('S-08')}>
              <rect x={665} y={432} width={132} height={62} rx={8} fill={isStreamActive('S-08') ? 'rgba(239,68,68,0.16)' : '#111827'} stroke={isStreamActive('S-08') ? '#EF4444' : 'rgba(239,68,68,0.45)'} strokeWidth={1.5} strokeDasharray="4 3" />
              <text x={731} y={452} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FCA5A5">CROP END SCRAP</text>
              <text x={731} y={469} textAnchor="middle" fontSize={11} fontWeight={700} fill="#F8FAFC" fontFamily="JetBrains Mono, monospace">
                {fmt(metrics.massa.cropEnd)} kg/jam
              </text>
              <text x={731} y={484} textAnchor="middle" fontSize={9.5} fill="#94A3B8">Potongan Ujung · 2,2%</text>
            </g>

            {/* ==================== TAG ALIRAN S-01..S-10 ==================== */}
            <StreamTag x={198} y={266} code="S-01" kategori={streamsByCode['S-01'].kategori} active={isStreamActive('S-01')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={262} y={172} code="S-02" kategori={streamsByCode['S-02'].kategori} active={isStreamActive('S-02')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={392} y={166} code="S-03" kategori={streamsByCode['S-03'].kategori} active={isStreamActive('S-03')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={412} y={266} code="S-04" kategori={streamsByCode['S-04'].kategori} active={isStreamActive('S-04')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={610} y={166} code="S-05" kategori={streamsByCode['S-05'].kategori} active={isStreamActive('S-05')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={504} y={386} code="S-06" kategori={streamsByCode['S-06'].kategori} active={isStreamActive('S-06')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={594} y={266} code="S-07" kategori={streamsByCode['S-07'].kategori} active={isStreamActive('S-07')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={731} y={386} code="S-08" kategori={streamsByCode['S-08'].kategori} active={isStreamActive('S-08')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={865} y={266} code="S-09" kategori={streamsByCode['S-09'].kategori} active={isStreamActive('S-09')} onSelect={setSelected} onHover={setHovered} />
            <StreamTag x={1061} y={266} code="S-10" kategori={streamsByCode['S-10'].kategori} active={isStreamActive('S-10')} onSelect={setSelected} onHover={setHovered} />
          </svg>
        </div>

        {/* Bar Pil Inspeksi Cepat S-01..S-10 */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] px-5 py-3">
          <span className="mr-2 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Inspeksi Aliran:
          </span>
          {metrics.streams.map((s) => {
            const isAct = isStreamActive(s.kode);
            const st = STREAM_STYLE[s.kategori];
            return (
              <button
                key={s.kode}
                type="button"
                onClick={() => setSelected({ type: 'stream', id: s.kode })}
                onMouseEnter={() => setHovered({ type: 'stream', id: s.kode })}
                onMouseLeave={() => setHovered(null)}
                className="num rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors"
                style={{
                  background: isAct ? st.stroke : 'rgba(11, 15, 25, 0.7)',
                  borderColor: isAct ? st.stroke : 'rgba(255, 255, 255, 0.12)',
                  color: isAct ? '#0B0F19' : '#E2E8F0',
                }}
              >
                {s.kode}
              </button>
            );
          })}
        </div>
      </section>

      {/* Panel Inspeksi Detail 4-Kartu (Aliran atau Unit Terpilih/Hover) */}
      <section className="cad-panel p-5">
        {activeStream ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-3">
                <span
                  className="num rounded-[4px] px-3 py-1 text-sm font-bold text-[#0B0F19]"
                  style={{ background: STREAM_STYLE[activeStream.kategori].stroke }}
                >
                  {activeStream.kode}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-[#F8FAFC]">{activeStream.nama}</h2>
                    <span
                      className="rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        background: STREAM_STYLE[activeStream.kategori].bg,
                        borderColor: STREAM_STYLE[activeStream.kategori].border,
                        color: STREAM_STYLE[activeStream.kategori].text,
                      }}
                    >
                      {STREAM_STYLE[activeStream.kategori].label}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#94A3B8]">
                    <span>{activeStream.dari}</span>
                    <ArrowRight size={12} className="text-[#F97316]" />
                    <span className="font-medium text-[#F8FAFC]">{activeStream.ke}</span>
                  </div>
                </div>
              </div>
              <span className="text-xs text-[#64748B]">
                {hovered ? 'Mode pratinjau hover' : 'Aliran terseleksi'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Layers size={12} /> Fase / Material
                </div>
                <div className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">{activeStream.fase}</div>
              </div>
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Weight size={12} /> Laju Massa Real-time
                </div>
                <div className="num mt-1.5 text-lg font-bold text-[#F8FAFC]">
                  {fmt(activeStream.lajuMassaKgJam, 0)}{' '}
                  <span className="text-xs font-medium text-[#94A3B8]">kg/jam</span>
                </div>
              </div>
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Thermometer size={12} /> Suhu Aliran
                </div>
                <div className="num mt-1.5 text-lg font-bold text-[#F97316]">
                  {fmt(activeStream.suhuC, 0)}{' '}
                  <span className="text-xs font-medium text-[#94A3B8]">°C</span>
                </div>
              </div>
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Info size={12} /> Keterangan Teknis
                </div>
                <div className="num mt-1.5 text-xs font-medium leading-relaxed text-[#CBD5E1]">
                  {activeStream.catatan}
                </div>
              </div>
            </div>
          </div>
        ) : activeUnit ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-3">
                <span className="num rounded-[4px] bg-[#1E293B] px-3 py-1 text-sm font-bold text-[#38BDF8]">
                  {activeUnit.kode}
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#F8FAFC]">{activeUnit.nama}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#94A3B8]">
                    <span>Aliran terhubung:</span>
                    {activeUnit.aliranTerkait.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelected({ type: 'stream', id: c })}
                        className="num rounded-[4px] border border-white/[0.1] bg-[#0B0F19]/75 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#F8FAFC] hover:border-[#F97316] hover:text-[#F97316]"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-[#F97316]/40 bg-[#F97316]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FDBA74]">
                {hovered ? 'Pratinjau Unit PFD' : 'Unit Peralatan PFD'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Layers size={12} /> Fase / Operasi
                </div>
                <div className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">{activeUnit.fase}</div>
              </div>
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Weight size={12} /> Laju Massa Unit
                </div>
                <div className="num mt-1.5 text-lg font-bold text-[#F8FAFC]">
                  {fmt(activeUnit.lajuMassaKgJam, 0)}{' '}
                  <span className="text-xs font-medium text-[#94A3B8]">kg/jam</span>
                </div>
              </div>
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Flame size={12} /> Suhu Operasi
                </div>
                <div className="num mt-1.5 text-lg font-bold text-[#F97316]">
                  {fmt(activeUnit.suhuC, 0)}{' '}
                  <span className="text-xs font-medium text-[#94A3B8]">°C</span>
                </div>
              </div>
              <div className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/65 p-3.5">
                <div className="eyebrow flex items-center gap-1.5">
                  <Info size={12} /> Ringkasan Beban
                </div>
                <div className="num mt-1.5 text-xs font-medium leading-relaxed text-[#CBD5E1]">
                  {activeUnit.keterangan}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
