import { formatCompact } from "@/lib/money";

export function PageHeader({ title, subtitle, children }: { title: React.ReactNode; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="h-[62px] bg-white border-b border-line flex items-center px-6 gap-4 sticky top-0 z-10">
      <div className="min-w-0">
        <h1 className="text-lg font-bold leading-tight">{title}</h1>
        {subtitle && <div className="text-xs text-ink2">{subtitle}</div>}
      </div>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </header>
  );
}

export function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="card">
      <div className="text-xs text-ink2">{label}</div>
      <div className="text-2xl font-bold my-1.5 tracking-tight">{value}</div>
      {hint && <div className="text-[11.5px] text-ink2">{hint}</div>}
    </div>
  );
}

export function Delta({ current, previous, invert = false }: { current: number; previous: number; invert?: boolean }) {
  if (!previous) return <span className="text-ink3">sem base de comparação</span>;
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const good = invert ? pct <= 0 : pct >= 0;
  return (
    <span className={`font-semibold ${good ? "text-good" : "text-crit"}`}>
      {pct >= 0 ? "▲" : "▼"} {Math.abs(pct).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
    </span>
  );
}

export function Dot({ color, size = 9 }: { color: string; size?: number }) {
  return <span className="inline-block rounded-full shrink-0" style={{ background: color, width: size, height: size }} />;
}

export function Money({ cents, compact = false, signed = false, className = "" }: { cents: number; compact?: boolean; signed?: boolean; className?: string }) {
  const text = compact
    ? formatCompact(cents)
    : (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const color = signed ? (cents < 0 ? "text-crit" : "text-good") : "";
  return <span className={`num ${color} ${className}`}>{text}</span>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="text-center py-10 text-ink2">
      <div className="font-semibold text-ink mb-1">{title}</div>
      <div className="text-xs">{children}</div>
    </div>
  );
}
