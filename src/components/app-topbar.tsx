"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { navItemsForRole, roleLabel } from "@/lib/nav";

export function AppTopbar({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const items = navItemsForRole(user?.role);
  const current = items.find((i) => pathname === i.href || (i.href !== "/dashboard" && pathname.startsWith(i.href + "/")));

  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 backdrop-blur">
      <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenu}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 lg:hidden"
            aria-label="Open menu"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div>
            <p className="text-sm font-semibold text-zinc-950">{current?.label || "Dashboard"}</p>
            <p className="text-xs text-zinc-500">{current?.description || "Schobase workspace"}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-zinc-900">{user.username}</p>
              <p className="text-xs text-zinc-500">{roleLabel(user.role)}{user.schoolName ? ` · ${user.schoolName}` : ""}</p>
            </div>
          ) : null}
          <a
            href="/logout"
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
          >
            Sign out
          </a>
        </div>
      </div>
    </header>
  );
}
