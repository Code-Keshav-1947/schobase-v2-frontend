"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { RequireAuth } from "@/components/require-auth";
import { navItemsForRole } from "@/lib/nav";
import { AppSidebar } from "@/components/app-sidebar";
import { AppTopbar } from "@/components/app-topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const items = navItemsForRole(user?.role);

  return (
    <RequireAuth>
      <div className="min-h-screen bg-zinc-50">
        <div className="mx-auto flex min-h-screen w-full max-w-[1600px]">
          <div className="hidden w-72 shrink-0 lg:block">
            <div className="sticky top-0 h-screen">
              <AppSidebar items={items} schoolName={user?.schoolName} />
            </div>
          </div>

          {mobileOpen ? (
            <div className="fixed inset-0 z-40 lg:hidden">
              <button
                aria-label="Close menu"
                className="absolute inset-0 bg-zinc-950/30"
                onClick={() => setMobileOpen(false)}
              />
              <div className="absolute inset-y-0 left-0 w-80 max-w-[85vw] bg-white shadow-xl">
                <AppSidebar
                  items={items}
                  schoolName={user?.schoolName}
                  onNavigate={() => setMobileOpen(false)}
                />
              </div>
            </div>
          ) : null}

          <div className="min-w-0 flex-1">
            <AppTopbar onMenu={() => setMobileOpen(true)} />
            <main className="px-4 py-6 sm:px-6 sm:py-8">{children}</main>
          </div>
        </div>
      </div>
    </RequireAuth>
  );
}
