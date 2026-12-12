"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";

function RequireAuthInner({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (loading || user) return;
    const query = searchParams.toString();
    const current = pathname + (query ? `?${query}` : "");
    const isAuthPage = pathname === "/login" || pathname === "/logout";
    if (isAuthPage) {
      router.replace("/login");
      return;
    }
    router.replace(`/login?next=${encodeURIComponent(current)}`);
  }, [loading, user, router, pathname, searchParams]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-6">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="h-2 w-24 animate-pulse rounded bg-zinc-200" />
          <div className="mt-4 h-4 w-full animate-pulse rounded bg-zinc-100" />
          <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-zinc-100" />
          <p className="mt-6 text-sm text-zinc-500">Checking your session…</p>
        </div>
      </div>
    );
  }

  if (!user) return null;
  return <>{children}</>;
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-6 text-sm text-zinc-500">
          Loading…
        </div>
      }
    >
      <RequireAuthInner>{children}</RequireAuthInner>
    </Suspense>
  );
}
