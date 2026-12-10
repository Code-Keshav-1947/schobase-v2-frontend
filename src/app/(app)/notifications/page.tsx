"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";

type NotificationItem = { id: string; title: string; message: string; type?: string; isRead: boolean; createdAt: string; schoolId?: string | null };
type NotificationsResponse = { notifications: NotificationItem[]; meta?: { total?: number; unreadCount?: number; page?: number; totalPages?: number } };

export default function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [showCompose, setShowCompose] = useState(false);
  const [sending, setSending] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", message: "", type: "GENERAL", target: "school" as "school" | "user" | "all", userId: "" });

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "10" });
      if (filter === "unread") qs.set("unreadOnly", "true");
      const res = await api<NotificationsResponse>(`/api/notifications?${qs.toString()}`);
      setItems(res.notifications || []);
      setUnread(res.meta?.unreadCount ?? 0);
      setTotal(res.meta?.total ?? (res.notifications || []).length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load notifications.");
    } finally { setLoading(false); }
  }, [page, filter]);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [user, load]);

  async function markRead(id: string) {
    try {
      await api(`/api/notifications/${id}/read`, { method: "PATCH" });
      setItems((prev) => prev.map((n) => n.id === id ? { ...n, isRead: true } : n));
      setUnread((c) => Math.max(0, c - 1));
    } catch {}
  }

  async function markAll() {
    try {
      await api(`/api/notifications/read-all`, { method: "PATCH" });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnread(0);
    } catch { setError("Could not mark all as read."); }
  }

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    setSending(true); setComposeError(null);
    try {
      const payload: Record<string, unknown> = {
        title: form.title.trim(),
        message: form.message.trim(),
        type: form.type.trim() || "GENERAL",
      };
      if (form.target === "user") {
        if (!form.userId.trim()) throw new Error("User ID is required for a direct notification.");
        payload.userId = form.userId.trim();
      } else if (form.target === "all") {
        payload.broadcastAll = true;
      } else {
        if (user?.role === "ADMIN") {
          if (user.schoolId) payload.schoolId = user.schoolId;
          else throw new Error("As admin, choose a specific user target or broadcast to all. School-targeted send needs a school context.");
        }
      }
      await api("/api/notifications", { method: "POST", body: JSON.stringify(payload) });
      setShowCompose(false);
      setForm({ title: "", message: "", type: "GENERAL", target: "school", userId: "" });
      await load();
    } catch (e) {
      setComposeError(e instanceof Error ? e.message : "Failed to send notification.");
    } finally { setSending(false); }
  }

  const canSend = user?.role === "ADMIN" || user?.role === "SCHOOL_ADMIN";

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" description="Updates and messages for your account." action={
        <div className="flex items-center gap-2">
          <select value={filter} onChange={(e) => { setPage(1); setFilter(e.target.value as "all" | "unread"); }} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm">
            <option value="all">All</option>
            <option value="unread">Unread</option>
          </select>
          <button onClick={() => void markAll()} disabled={unread === 0} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50">Mark all read</button>
          {canSend ? <button onClick={() => setShowCompose((v) => !v)} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">{showCompose ? "Close" : "New notification"}</button> : null}
        </div>
      } />

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      {showCompose && canSend ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-zinc-950">Send notification</h2>
          <p className="mt-1 text-sm text-zinc-600">
            {user?.role === "SCHOOL_ADMIN" ? "Send to your school or a specific user in your school." : "Send to a user, or broadcast to all users (admin)."}
          </p>
          {composeError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{composeError}</div> : null}
          <form onSubmit={onSend} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium text-zinc-800">Title *</span>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium text-zinc-800">Message *</span>
              <textarea required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={3} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Type</span>
              <input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} placeholder="GENERAL" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Target</span>
              <select value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value as "school" | "user" | "all" })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                <option value="school">{user?.role === "SCHOOL_ADMIN" ? "My school (default)" : "My school / school context"}</option>
                <option value="user">Specific user (by user ID)</option>
                {user?.role === "ADMIN" ? <option value="all">All users (broadcast)</option> : null}
              </select>
            </label>
            {form.target === "user" ? (
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1.5 block font-medium text-zinc-800">Target user ID *</span>
                <input required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} placeholder="User ID" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
              </label>
            ) : null}
            <div className="sm:col-span-2 flex items-center gap-3">
              <button type="submit" disabled={sending} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{sending ? "Sending..." : "Send notification"}</button>
              <button type="button" onClick={() => setShowCompose(false)} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-100 px-5 py-3 text-sm text-zinc-600">
          {unread > 0 ? <span><span className="font-medium text-zinc-900">{unread}</span> unread</span> : <span>All caught up</span>}
        </div>
        <div className="divide-y divide-zinc-100">
          {loading ? (
            <div className="px-5 py-8 text-sm text-zinc-500">Loading notifications...</div>
          ) : items.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-zinc-900">No notifications</p>
              <p className="mt-1 text-sm text-zinc-600">Nothing to show right now.</p>
            </div>
          ) : items.map((n) => (
            <div key={n.id} className={`px-5 py-4 ${n.isRead ? "bg-white" : "bg-zinc-50/70"}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {!n.isRead ? <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" /> : null}
                    <p className="text-sm font-medium text-zinc-900">{n.title}</p>
                    {n.type ? <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600">{n.type}</span> : null}
                  </div>
                  <p className="mt-1 text-sm leading-6 text-zinc-600">{n.message}</p>
                  <p className="mt-2 text-xs text-zinc-500">{formatDate(n.createdAt)}</p>
                </div>
                {!n.isRead ? (
                  <button onClick={() => void markRead(n.id)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900">Mark read</button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>
    </div>
  );
}
