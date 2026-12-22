/** Kartu KPI bergaya Dark Floating HUD — glassmorphism gelap, angka JetBrains Mono tabular. */
export default function KpiCard({ icon: Icon, label, value, unit, accent = 'neutral', children }) {
  const iconStyle =
    accent === 'hot'
      ? 'border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]'
      : accent === 'warn'
        ? 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]'
        : accent === 'cool'
          ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]'
          : 'border-white/[0.1] bg-[#1E293B]/70 text-[#38BDF8]';

  return (
    <div className="cad-panel flex flex-col justify-between gap-2.5 p-3.5 transition-colors hover:border-white/[0.14]">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
        {Icon && (
          <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border ${iconStyle}`}>
            <Icon size={13} strokeWidth={1.8} />
          </div>
        )}
      </div>

      <div className="num flex items-baseline gap-1.5">
        <span className="text-[22px] font-semibold leading-none tracking-tight text-[#F8FAFC]">{value}</span>
        {unit && <span className="text-[11px] font-medium text-[#94A3B8]">{unit}</span>}
      </div>

      {children && (
        <div className="border-t border-white/[0.07] pt-2 text-[11px] leading-relaxed text-[#94A3B8]">
          {children}
        </div>
      )}
    </div>
  );
}
