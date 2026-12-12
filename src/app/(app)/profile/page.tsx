"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { roleLabel } from "@/lib/nav";
import { formatDate } from "@/lib/format";

type ClassInfo = { id: string; name: string };

export default function ProfilePage() {
  const { user } = useAuth();
  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null);

  useEffect(() => {
    if (!user?.classId) return;
    let cancelled = false;
    api<ClassInfo>(`/api/classes/${user.classId}`)
      .then((c) => { if (!cancelled) setClassInfo(c); })
      .catch(() => { if (!cancelled) setClassInfo(null); });
    return () => { cancelled = true; };
  }, [user?.classId]);

  const resolvedClassName = !user?.classId ? "Not assigned" : (classInfo?.name || "Assigned");

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" description="Your account details and session information." />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-zinc-950">Account</h2>
          <p className="mt-1 text-sm text-zinc-600">Information from your current session.</p>
          {user ? (
            <dl className="mt-5 space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
                <dt className="text-sm text-zinc-500">Username</dt>
                <dd className="text-sm font-medium text-zinc-900">{user.username}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
                <dt className="text-sm text-zinc-500">Email</dt>
                <dd className="break-all text-right text-sm font-medium text-zinc-900">{user.email}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
                <dt className="text-sm text-zinc-500">Role</dt>
                <dd className="text-sm font-medium text-zinc-900">{roleLabel(user.role)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-sm text-zinc-500">Account created</dt>
                <dd className="text-sm text-zinc-700">{formatDate(user.createdAt)}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-sm text-zinc-600">Your account details will appear here.</p>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-zinc-950">School context</h2>
          <p className="mt-1 text-sm text-zinc-600">The school and class connected to your account.</p>
          <dl className="mt-5 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
              <dt className="text-sm text-zinc-500">School</dt>
              <dd className="text-right text-sm font-medium text-zinc-900">{user?.schoolName || "Not assigned"}</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-sm text-zinc-500">Class</dt>
              <dd className="text-right text-sm font-medium text-zinc-900">{resolvedClassName}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-zinc-950">Security</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          Your session uses secure, HttpOnly cookies with automatic token refresh. To end this session on this device, use <span className="font-medium text-zinc-900">Sign out</span>.
        </p>
      </section>
    </div>
  );
}
