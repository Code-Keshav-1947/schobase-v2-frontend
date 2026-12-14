"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/nav";

export function AppSidebar({
  items,
  schoolName,
  onNavigate,
}: {
  items: NavItem[];
  schoolName?: string | null;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-full flex-col border-r border-zinc-200 bg-white">
      <div className="border-b border-zinc-200 px-5 py-5">
        <Link href="/dashboard" className="flex items-center gap-3" onClick={onNavigate}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-sm font-semibold text-white">
            S
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-950">Schobase</p>
            <p className="truncate text-xs text-zinc-500">{schoolName || "School management"}</p>
          </div>
        </Link>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-1 px-3 py-4">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm transition ${
                active
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
              }`}
            >
              <span className="font-medium">{item.label}</span>
              {active ? <span className="h-1.5 w-1.5 rounded-full bg-white/70" aria-hidden="true" /> : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-zinc-200 px-4 py-4">
        <p className="text-xs leading-5 text-zinc-500">
          Secure access with role-based permissions.
        </p>
      </div>
    </aside>
  );
}
