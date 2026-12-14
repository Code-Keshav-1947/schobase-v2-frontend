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

export default function SchoolAdminsPage() {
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
      const res = await api<{ schoolAdmins: Person[]; meta?: { total?: number; totalPages?: number } }>(`/api/school-admins?${qs.toString()}`);
      setItems(res.schoolAdmins || []);
      setTotal(res.meta?.total ?? (res.schoolAdmins || []).length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load school admins.");
    } finally { setLoading(false); }
  }, [user, q, page]);

  useEffect(() => { const t = setTimeout(() => { void load(); }, 0); return () => clearTimeout(t); }, [load]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    api<{ schools: School[] }>("/api/schools?limit=100&page=1").then((r) => setSchools(r.schools || [])).catch(() => {});
  }, [user]);

  function openCreate() { setEditing(null); setForm(empty); setFormError(null); setShowForm(true); }
  function openEdit(a: Person) { setEditing(a); setForm({ username: a.user?.username || "", email: a.user?.email || "", password: "", schoolId: a.schoolId || "" }); setFormError(null); setShowForm(true); }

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
        await api(`/api/school-admins/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        const schoolId = user.role === "ADMIN" ? form.schoolId : (user.schoolId || "");
        if (!schoolId) throw new Error("School is required.");
        await api("/api/school-admins", { method: "POST", body: JSON.stringify({ username: form.username.trim(), email: form.email.trim(), password: form.password, schoolId }) });
      }
      setForm(empty); setShowForm(false); setEditing(null);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to save school admin.");
    } finally { setSaving(false); }
  }

  async function onDelete() {
    if (!confirmDelete) return;
    try { await api(`/api/school-admins/${confirmDelete.id}`, { method: "DELETE" }); setConfirmDelete(null); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to delete school admin."); }
  }

  const canCreate = user?.role === "ADMIN";
  const canDelete = user?.role === "ADMIN";

  return (
    <RoleGate allow={["ADMIN", "SCHOOL_ADMIN"]}>
      <div className="space-y-6">
        <PageHeader title="School Admins" description="School administrator accounts in your scope." action={
          <div className="flex items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 sm:w-64" />
            {canCreate ? <button onClick={() => { if (showForm && !editing) setShowForm(false); else openCreate(); }} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">{showForm && !editing ? "Close" : "Add school admin"}</button> : null}
          </div>
        } />
        {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        {showForm ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-zinc-950">{editing ? "Edit school admin" : "Add school admin"}</h2>
            <p className="mt-1 text-sm text-zinc-600">{editing ? "Update school admin details. Leave password blank to keep it unchanged." : "Create a school admin account and profile."}</p>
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
                <button type="submit" disabled={saving} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{saving ? "Saving..." : editing ? "Save changes" : "Create school admin"}</button>
                <button type="button" onClick={() => { setShowForm(false); setEditing(null); }} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
              </div>
            </form>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600"><tr>
                <th className="px-4 py-3 font-medium">Admin</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">School</th><th className="px-4 py-3 font-medium">Created</th><th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>Loading school admins...</td></tr>
                : items.length === 0 ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>No school admins found.</td></tr>
                : items.map((a) => (
                  <tr key={a.id} className="text-zinc-700">
                    <td className="px-4 py-3"><div className="font-medium text-zinc-900">{a.user?.username || "—"}</div><div className="font-mono text-xs text-zinc-500">{a.id}</div></td>
                    <td className="px-4 py-3">{a.user?.email || "—"}</td>
                    <td className="px-4 py-3 text-xs text-zinc-600">{schools.find(s=>s.id===a.schoolId)?.name || <span className="font-mono">{a.schoolId || "—"}</span>}</td>
                    <td className="px-4 py-3 text-zinc-500">{formatDate(a.createdAt)}</td>
                    <td className="px-4 py-3"><div className="flex justify-end gap-2"><button onClick={() => openEdit(a)} className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Edit</button>{canDelete ? <button onClick={() => setConfirmDelete(a)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button> : null}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
        {!canCreate ? <p className="text-xs text-zinc-500">You can view and update school admin accounts for your school.</p> : null}

        <ConfirmDialog
          open={!!confirmDelete}
          title="Delete school admin"
          message={confirmDelete ? `Delete ${confirmDelete.user?.username || "this school admin"}? This will also remove their user account.` : ""}
          confirmLabel="Delete"
          tone="danger"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => void onDelete()}
        />
      </div>
    </RoleGate>
  );
}
