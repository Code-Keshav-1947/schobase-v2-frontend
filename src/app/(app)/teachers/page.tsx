"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { Pagination } from "@/components/pagination";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Person = { id: string; schoolId?: string; createdAt?: string; user?: { username?: string; email?: string; role?: string } };
type School = { id: string; name: string };

const empty = { username: "", email: "", password: "", schoolId: "" };

export default function TeachersPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Person[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [confirmDelete, setConfirmDelete] = useState<Person | null>(null);

  useEffect(() => { const t = setTimeout(() => { setPage(1); setQ(search.trim()); }, 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "10" });
      if (q) qs.set("search", q);
      const res = await api<{ teachers: Person[]; meta?: { total?: number; totalPages?: number } }>(`/api/teachers?${qs.toString()}`);
      setItems(res.teachers || []);
      setTotal(res.meta?.total ?? (res.teachers || []).length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load teachers.");
    } finally { setLoading(false); }
  }, [user, q, page]);

  useEffect(() => { const t = setTimeout(() => { void load(); }, 0); return () => clearTimeout(t); }, [load]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    api<{ schools: School[] }>("/api/schools?limit=100&page=1").then((r) => setSchools(r.schools || [])).catch(() => {});
  }, [user]);

  function openCreate() { setEditing(null); setForm(empty); setFormError(null); setShowForm(true); }
  function openEdit(t: Person) {
    setEditing(t);
    setForm({ username: t.user?.username || "", email: t.user?.email || "", password: "", schoolId: t.schoolId || "" });
    setFormError(null); setShowForm(true);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true); setFormError(null);
    try {
      if (editing) {
        const payload: Record<string, unknown> = {};
        if (form.username.trim() && form.username.trim() !== (editing.user?.username || "")) payload.username = form.username.trim();
        if (form.email.trim() && form.email.trim() !== (editing.user?.email || "")) payload.email = form.email.trim();
        if (form.password) payload.password = form.password;
        if (user.role === "ADMIN" && form.schoolId && form.schoolId !== editing.schoolId) payload.schoolId = form.schoolId;
        if (Object.keys(payload).length === 0) throw new Error("No changes to save.");
        await api(`/api/teachers/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        const schoolId = user.role === "ADMIN" ? form.schoolId : (user.schoolId || "");
        if (!schoolId) throw new Error("School is required.");
        await api("/api/teachers", { method: "POST", body: JSON.stringify({ username: form.username.trim(), email: form.email.trim(), password: form.password, schoolId }) });
      }
      setShowForm(false); setEditing(null); setForm(empty);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to save teacher.");
    } finally { setSaving(false); }
  }

  async function onDelete() {
    if (!confirmDelete) return;
    try { await api(`/api/teachers/${confirmDelete.id}`, { method: "DELETE" }); setConfirmDelete(null); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to delete teacher."); }
  }

  return (
    <RoleGate allow={["ADMIN", "SCHOOL_ADMIN"]}>
      <div className="space-y-6">
        <PageHeader title="Teachers" description="Teacher accounts in your scope." action={
          <div className="flex items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 sm:w-64" />
            <button onClick={() => { if (showForm && !editing) { setShowForm(false); } else { openCreate(); } }} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">{showForm && !editing ? "Close" : "Add teacher"}</button>
          </div>
        } />
        {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        {showForm ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-zinc-950">{editing ? "Edit teacher" : "Add teacher"}</h2>
            <p className="mt-1 text-sm text-zinc-600">{editing ? "Update teacher details. Leave password blank to keep it unchanged." : "Create a teacher account and profile."}</p>
            {formError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div> : null}
            <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Username {editing ? "" : "*"}</span><input required={!editing} value={form.username} onChange={(e)=>setForm({...form,username:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Email {editing ? "" : "*"}</span><input required={!editing} type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Password {editing ? "(leave blank to keep)" : "*"}</span><input required={!editing} type="password" minLength={6} value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              {user?.role === "ADMIN" ? (
                <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">School {editing ? "" : "*"}</span>
                  <select required={!editing} value={form.schoolId} onChange={(e)=>setForm({...form,schoolId:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                    <option value="">Select a school</option>
                    {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
              ) : (
                <div className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">School</span><div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-zinc-700">{user?.schoolName || user?.schoolId || "Your school"}</div></div>
              )}
              <div className="sm:col-span-2 flex items-center gap-3">
                <button type="submit" disabled={saving} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{saving ? "Saving..." : editing ? "Save changes" : "Create teacher"}</button>
                <button type="button" onClick={() => { setShowForm(false); setEditing(null); }} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
              </div>
            </form>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600"><tr>
                <th className="px-4 py-3 font-medium">Teacher</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">School</th><th className="px-4 py-3 font-medium">Created</th><th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>Loading teachers...</td></tr>
                : items.length === 0 ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>No teachers found.</td></tr>
                : items.map((t) => (
                  <tr key={t.id} className="text-zinc-700">
                    <td className="px-4 py-3"><div className="font-medium text-zinc-900">{t.user?.username || "—"}</div><div className="font-mono text-xs text-zinc-500">{t.id}</div></td>
                    <td className="px-4 py-3">{t.user?.email || "—"}</td>
                    <td className="px-4 py-3 text-xs text-zinc-600">{schools.find(s=>s.id===t.schoolId)?.name || <span className="font-mono">{t.schoolId || "—"}</span>}</td>
                    <td className="px-4 py-3 text-zinc-500">{formatDate(t.createdAt)}</td>
                    <td className="px-4 py-3"><div className="flex justify-end gap-2"><button onClick={() => openEdit(t)} className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Edit</button><button onClick={() => setConfirmDelete(t)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>

        <ConfirmDialog
          open={!!confirmDelete}
          title="Delete teacher"
          message={confirmDelete ? `Delete ${confirmDelete.user?.username || "this teacher"}? This will also remove their user account.` : ""}
          confirmLabel="Delete"
          tone="danger"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => void onDelete()}
        />
      </div>
    </RoleGate>
  );
}
