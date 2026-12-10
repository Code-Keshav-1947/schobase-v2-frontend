"use client";

import { useAuth } from "@/components/auth-provider";
import { roleLabel } from "@/lib/nav";

export function RoleGate({
  allow,
  children,
}: {
  allow: string[];
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  if (!user) return null;
  if (!allow.includes(user.role)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-medium text-zinc-500">Access restricted</p>
        <h2 className="mt-2 text-xl font-semibold text-zinc-950">You don&apos;t have access to this page</h2>
        <p className="mt-2 text-sm text-zinc-600">
          Your role ({roleLabel(user.role)}) doesn&apos;t have permission to view this section.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
