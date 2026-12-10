"use client";

import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { roleLabel } from "@/lib/nav";
import { formatDate } from "@/lib/format";

export default function ProfilePage() {
  const { user } = useAuth();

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
              <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
                <dt className="text-sm text-zinc-500">User ID</dt>
                <dd className="break-all text-right font-mono text-xs text-zinc-700">{user.id}</dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-sm text-zinc-500">Account created</dt>
                <dd className="text-sm text-zinc-700">{formatDate(user.createdAt)}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-sm text-zinc-600">No session loaded.</p>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-zinc-950">School context</h2>
          <p className="mt-1 text-sm text-zinc-600">Scope used for access and data filtering.</p>
          <dl className="mt-5 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
              <dt className="text-sm text-zinc-500">School</dt>
              <dd className="text-right text-sm font-medium text-zinc-900">{user?.schoolName || (user?.schoolId ? "Assigned" : "Not applicable")}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
              <dt className="text-sm text-zinc-500">School ID</dt>
              <dd className="break-all text-right font-mono text-xs text-zinc-700">{user?.schoolId || "—"}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3">
              <dt className="text-sm text-zinc-500">Profile ID</dt>
              <dd className="break-all text-right font-mono text-xs text-zinc-700">{user?.profileId || "—"}</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-sm text-zinc-500">Class ID</dt>
              <dd className="break-all text-right font-mono text-xs text-zinc-700">{user?.classId || "—"}</dd>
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
