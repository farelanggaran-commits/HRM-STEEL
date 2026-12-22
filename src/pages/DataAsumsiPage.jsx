import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Database,
  Flame,
  Layers,
} from 'lucide-react';
import {
  BASELINE_CONSISTENCY_NOTES,
  DESIGN_ASSUMPTION_CARDS,
  ENGINEERING_REFERENCES,
  HEAT_TRANSFER_EQUATIONS,
  MATERIAL_PROPERTIES_AISI1045,
  PARAMETER_RANGES,
  PLANT_DESIGN_BASIS,
  SUB_THERMAL_PROFILES,
} from '../data/engineeringSpecs';
import { fmt } from '../utils/format';

const RUMUS_AKTIF = [
  { nama: 'Laju Massa Produk Jadi', rumus: 'ṁ_out = 0,96 × ṁ_in   (kg/jam)', ket: 'Mill scale 1,8% + Crop end 2,2% = 4,0% loss' },
  { nama: 'Produksi Tahunan', rumus: 'P_th = (ṁ_out / 1.000) × 7.500   (ton/tahun)', ket: 'Basis 7.500 jam operasi efektif/tahun' },
  { nama: 'Panas Diserap Baja', rumus: 'Q_steel = (ṁ_in / 3.600) × 0,62 × (T_furnace − 30)   (kW)', ket: 'c_p rata-rata baja 0,62 kJ/kg·K' },
  { nama: 'Input Energi Gas Alam', rumus: 'Q_fuel = Q_steel / 0,60  (kW)  |  Q_GJ = Q_fuel × 0,0036  (GJ/jam)', ket: 'Efisiensi termal tungku η = 60%' },
  { nama: 'Laju Volumetrik Gas Alam', rumus: 'V_gas = (Q_fuel × 3,6) / 37,2   (Nm³/jam)', ket: 'LHV gas alam CH₄ = 37,2 MJ/Nm³' },
  { nama: 'Beban Listrik Utama', rumus: 'P_elec = ((kapasitas × 90) + 650 + 450) / 1.000   (MW)', ket: 'Rolling 90 kWh/t + Pompa 650 kW + Crane 450 kW' },
];

export default function DataAsumsiPage() {
  const B = PLANT_DESIGN_BASIS;

  const basisRows = [
    { param: 'Kapasitas Desain Tahunan', nilai: `${fmt(B.kapasitasDesainTonTahun)} ton/tahun`, ket: `Jam operasi ${fmt(B.jamOperasiPerTahun)} jam/tahun (~85,6% ketersediaan)` },
    { param: 'Material & Dimensi Billet Awal', nilai: `${B.materialBaja} · 150 × 150 × 6.000 mm`, ket: `ρ = ${fmt(B.densitasBajaKgM3)} kg/m³ · massa ±${fmt(B.massaPerBilletKg)} kg/batang` },
    { param: 'Dimensi Produk Akhir', nilai: `Ø ${fmt(B.dimensiProdukAkhirMm.diameter, 1)} mm × 12,0 m`, ket: `Reduksi luas total ${fmt(B.reduksiLuasTotalPersen, 1)}% (22.500 → 201 mm²)` },
    { param: 'Fraksi Massa (Yield / Scale / Crop)', nilai: '96,0% / 1,8% / 2,2%', ket: 'Neraca baja tertutup 100,0% sepanjang lini produksi' },
    { param: 'Konstanta Termal Baja & Bahan Bakar', nilai: `c_p = ${fmt(B.cpBajaKjKgK, 2)} kJ/kg·K · LHV = ${fmt(B.lhvGasAlamMjNm3, 1)} MJ/Nm³`, ket: `T_amb = ${B.suhuAmbienC} °C · η_furnace = ${fmt(B.efisiensiFurnace * 100)}%` },
    {
      param: 'Rentang Parameter Simulasi',
      nilai: `${PARAMETER_RANGES.kapasitasTonJam.min}–${PARAMETER_RANGES.kapasitasTonJam.max} t/j · ${PARAMETER_RANGES.suhuFurnace.min}–${PARAMETER_RANGES.suhuFurnace.max} °C · ${PARAMETER_RANGES.kecepatanRolling.min}–${PARAMETER_RANGES.kecepatanRolling.max} m/s`,
      ket: 'Dapat diubah real-time melalui HUD Tab 3D Plant & Studio Alur Proses',
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Sifat Fisik Material — Baja Karbon AISI 1045 & Bahan Bakar */}
      <section className="cad-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
              <Layers size={17} strokeWidth={1.9} />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold text-[#F8FAFC]">
                Sifat Fisik Material — Baja Karbon AISI 1045 &amp; Bahan Bakar
              </h1>
              <p className="text-xs text-[#94A3B8]">
                Konstanta termofisika utama yang menjadi acuan perhitungan simulasi Digital Twin HRM-STEEL.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-white/[0.1] bg-[#0B0F19]/65 px-3 py-1 text-xs font-semibold text-[#38BDF8]">
            Standar ASTM A29 / AISI 1045
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#0B0F19]/65 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                <th className="px-5 py-3">Properti Material / Bahan Bakar</th>
                <th className="px-4 py-3 text-center">Simbol</th>
                <th className="px-4 py-3 text-right">Nilai</th>
                <th className="px-4 py-3">Satuan</th>
                <th className="px-5 py-3">Keterangan Teknik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {MATERIAL_PROPERTIES_AISI1045.map((row) => (
                <tr key={row.properti} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-3 font-semibold text-[#F8FAFC]">{row.properti}</td>
                  <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-[#F97316]">
                    {row.simbol}
                  </td>
                  <td className="num px-4 py-3 text-right font-bold text-[#F8FAFC]">{row.nilai}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#38BDF8]">{row.satuan}</td>
                  <td className="px-5 py-3 text-xs leading-relaxed text-[#94A3B8]">{row.keterangan}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Asumsi Basis Desain Pabrik + Ringkasan Rumus Perhitungan */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="cad-panel p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]">
              <Database size={16} strokeWidth={1.9} />
            </div>
            <div>
              <div className="eyebrow">Parameter Operasi &amp; Basis Desain</div>
              <h2 className="text-[15px] font-semibold text-[#F8FAFC]">Asumsi Basis Desain Pabrik</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {DESIGN_ASSUMPTION_CARDS.map((card) => (
              <div key={card.judul} className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/60 p-3.5">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#F97316]" />
                  <div>
                    <div className="text-xs font-semibold text-[#F8FAFC]">{card.judul}</div>
                    <div className="num mt-1 text-xs font-bold text-[#F97316]">{card.nilai}</div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[#94A3B8]">{card.detail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="cad-panel p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
              <Calculator size={16} strokeWidth={1.9} />
            </div>
            <div>
              <div className="eyebrow">Model Matematis · plantCalculations.js &amp; engineeringSpecs.ts</div>
              <h2 className="text-[15px] font-semibold text-[#F8FAFC]">Ringkasan Rumus Perhitungan</h2>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {RUMUS_AKTIF.map((r) => (
              <div key={r.nama} className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F8FAFC]">{r.nama}</span>
                </div>
                <div className="mt-1 rounded-[4px] border border-white/[0.07] bg-[#111827] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#38BDF8]">
                  {r.rumus}
                </div>
                <div className="mt-1 text-[10.5px] text-[#94A3B8]">{r.ket}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 3. Tabel Ringkas Basis Desain & Rentang Simulasi */}
      <section className="cad-panel overflow-hidden">
        <div className="border-b border-white/[0.08] bg-[#0B0F19]/60 px-4 py-2.5">
          <h2 className="text-[12.5px] font-semibold uppercase tracking-wider text-[#F8FAFC]">
            Ringkasan Basis Desain &amp; Rentang Simulasi Real-Time
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#0B0F19]/80 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                <th className="px-4 py-2">Parameter</th>
                <th className="px-4 py-2">Nilai Desain</th>
                <th className="px-4 py-2">Keterangan Teknis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {basisRows.map((r) => (
                <tr key={r.param} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-2 font-medium text-[#F8FAFC]">{r.param}</td>
                  <td className="num px-4 py-2 font-semibold text-[#F97316]">{r.nilai}</td>
                  <td className="px-4 py-2 text-[11.5px] text-[#94A3B8]">{r.ket}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Parameter Asumsi [BASELINE - PERLU VERIFIKASI USER] */}
      <section className="cad-panel overflow-hidden border-amber-500/40">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-amber-400" />
            <h2 className="text-[12.5px] font-semibold uppercase tracking-wider text-amber-300">
              Parameter Asumsi [BASELINE - PERLU VERIFIKASI USER]
            </h2>
          </div>
          <span className="num text-[10.5px] font-medium text-amber-300/80">
            Sumber: src/data/engineeringSpecs.ts
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
          <div className="min-w-0">
            <div className="eyebrow mb-2">Sub-Profil Suhu &amp; Waktu Tinggal</div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-white/[0.08] text-left text-[11.5px]">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0B0F19]/70 text-[10px] uppercase text-[#94A3B8]">
                    <th className="px-2.5 py-1.5">Sub-Zona</th>
                    <th className="px-2.5 py-1.5">Suhu Target</th>
                    <th className="px-2.5 py-1.5">Waktu Tinggal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {SUB_THERMAL_PROFILES.map((s) => (
                    <tr key={s.subZona}>
                      <td className="px-2.5 py-1.5 font-medium text-[#F8FAFC]">{s.subZona}</td>
                      <td className="num px-2.5 py-1.5 text-[#F97316]">{s.suhuTarget}</td>
                      <td className="num px-2.5 py-1.5 text-[#94A3B8]">{s.waktuTinggal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="min-w-0">
            <div className="eyebrow mb-2">Persamaan Perpindahan Panas Lanjutan</div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-white/[0.08] text-left text-[11.5px]">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0B0F19]/70 text-[10px] uppercase text-[#94A3B8]">
                    <th className="px-2.5 py-1.5">Mekanisme</th>
                    <th className="px-2.5 py-1.5">Persamaan &amp; Baseline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {HEAT_TRANSFER_EQUATIONS.map((eq) => (
                    <tr key={eq.mekanisme}>
                      <td className="px-2.5 py-1.5 font-medium text-[#F8FAFC]">{eq.mekanisme}</td>
                      <td className="px-2.5 py-1.5">
                        <div className="num font-semibold text-[#38BDF8]">{eq.persamaan}</div>
                        <div className="num text-[10.5px] text-[#94A3B8]">{eq.parameterBaseline}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="border-t border-white/[0.08] bg-[#0B0F19]/50 px-4 py-2.5">
          <div className="eyebrow mb-1.5">Catatan Konsistensi Sistem</div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {BASELINE_CONSISTENCY_NOTES.map((n) => (
              <div key={n.id} className="rounded-[4px] border border-white/[0.08] bg-[#111827]/85 p-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#F8FAFC]">{n.parameter}</span>
                  <span
                    className={`num rounded-[3px] px-1.5 py-0.5 text-[9.5px] font-semibold ${
                      n.isBaseline ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {n.id}
                  </span>
                </div>
                <div className="num mt-0.5 font-medium text-[#F97316]">{n.nilaiSaatIni}</div>
                <p className="mt-1 text-[#94A3B8]">{n.catatan}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Referensi Standar Teknik Mesin */}
      <section className="cad-panel p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]">
              <BookOpen size={16} strokeWidth={1.9} />
            </div>
            <div>
              <div className="eyebrow">Pustaka &amp; Rujukan Akademik</div>
              <h2 className="text-[15px] font-semibold text-[#F8FAFC]">Referensi Standar Teknik Mesin</h2>
            </div>
          </div>
          <Flame size={15} className="text-[#F97316]/60" />
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {ENGINEERING_REFERENCES.map((ref, idx) => (
            <div key={ref.kode} className="rounded-[6px] border border-white/[0.08] bg-[#0B0F19]/60 p-4">
              <div className="flex items-start gap-3">
                <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] bg-[#1E293B] text-[11px] font-bold text-[#38BDF8]">
                  {idx + 1}
                </span>
                <div>
                  <div className="text-xs font-bold text-[#F8FAFC]">{ref.penulis}</div>
                  <div className="mt-0.5 text-sm font-semibold italic text-[#E2E8F0]">{ref.judul}</div>
                  <div className="mt-0.5 text-[11px] font-medium text-[#F97316]">{ref.penerbit}</div>
                  <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">{ref.relevansi}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
