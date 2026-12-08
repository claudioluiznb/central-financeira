"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function MonthPicker({ month, param = "mes" }: { month: string; param?: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (
    <input
      type="month"
      className="input w-[150px]"
      value={month}
      onChange={(e) => {
        const p = new URLSearchParams(sp.toString());
        if (e.target.value) p.set(param, e.target.value);
        else p.delete(param);
        router.push(`${path}?${p.toString()}`);
      }}
      aria-label="Mês"
    />
  );
}
