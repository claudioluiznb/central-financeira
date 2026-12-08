"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { selectOperation } from "@/app/actions/selection";
import { logout } from "@/app/actions/auth";

type NavItem = { href: string; label: string; icon: string; section: string; badge?: number };

export function Sidebar(props: {
  entities: { slug: string; name: string; color: string; kind: string }[];
  selected: string;
  nav: NavItem[];
  user: { name: string; role: string; initials: string };
}) {
  const path = usePathname();
  const [pending, start] = useTransition();
  const sections = [...new Set(props.nav.map((n) => n.section))];
  const multi = props.entities.length > 1;
  return (
    <aside className="w-[232px] shrink-0 bg-side text-[#c9d3e3] flex flex-col px-3.5 py-4 sticky top-0 h-screen">
      <div className="flex items-center gap-2.5 text-white font-bold text-[15px] px-1.5 pb-4">
        <span className="grid place-items-center size-7 rounded-lg bg-gradient-to-br from-[#257de0] to-[#00b894] text-sm">◆</span>
        Central Financeira
      </div>
      <div className={`bg-side2 rounded-xl px-2.5 py-2.5 mb-3 ${pending ? "opacity-60" : ""}`}>
        <div className="text-[10px] uppercase tracking-wider text-[#7f8ca3] mb-1.5 px-1">Operações</div>
        {multi && (
          <OpButton on={props.selected === "all"} onClick={() => start(() => selectOperation("all"))}>
            <span className="size-2.5 rounded-full" style={{ background: `conic-gradient(${props.entities.map((e, i, a) => `${e.color} ${(i / a.length) * 100}% ${((i + 1) / a.length) * 100}%`).join(",")})` }} />
            Consolidado
          </OpButton>
        )}
        {props.entities.map((e) => (
          <OpButton
            key={e.slug}
            on={props.selected === e.slug || (!multi && true)}
            onClick={() => start(() => selectOperation(e.slug))}
          >
            <span className="size-2.5 rounded-full" style={{ background: e.color }} />
            {e.name}
            {e.kind === "pessoal" && <span className="ml-auto text-[10px] text-[#7f8ca3]">🔒 privado</span>}
          </OpButton>
        ))}
      </div>
      <nav className="flex-1 overflow-y-auto">
        {sections.map((s) => (
          <div key={s}>
            <div className="text-[10px] uppercase tracking-wider text-[#6f7c93] mt-3 mb-1.5 px-2">{s}</div>
            {props.nav
              .filter((n) => n.section === s)
              .map((n) => {
                const on = n.href === "/" ? path === "/" : path.startsWith(n.href);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    className={`flex items-center gap-2.5 px-2 py-[7px] rounded-lg text-[12.5px] ${on ? "bg-brand text-white font-semibold" : "hover:bg-white/5"}`}
                  >
                    <span className="w-4 text-center opacity-90">{n.icon}</span>
                    {n.label}
                    {!!n.badge && <span className="ml-auto bg-[#f47230] text-white rounded-full text-[10px] px-1.5 font-semibold">{n.badge}</span>}
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-2.5 pt-3 mt-2 border-t border-[#23324a]">
        <Link href="/conta" className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="grid place-items-center size-8 rounded-full bg-brand text-white text-xs font-bold shrink-0">{props.user.initials}</span>
          <span className="min-w-0">
            <span className="block text-white font-semibold text-[12.5px] truncate">{props.user.name}</span>
            <span className="block text-[11px] text-[#7f8ca3] truncate">{props.user.role}</span>
          </span>
        </Link>
        <form action={logout}>
          <button className="text-[11px] text-[#7f8ca3] hover:text-white cursor-pointer" title="Sair">Sair</button>
        </form>
      </div>
    </aside>
  );
}

function OpButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-1.5 py-1.5 rounded-md text-[12.5px] text-left cursor-pointer ${on ? "bg-white/10 text-white font-semibold" : "text-[#dfe6f1] hover:bg-white/5"}`}
    >
      {children}
    </button>
  );
}
