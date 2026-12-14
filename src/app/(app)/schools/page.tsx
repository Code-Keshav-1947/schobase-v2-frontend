"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { Pagination } from "@/components/pagination";
import { ConfirmDialog } from "@/components/confirm-dialog";

type School = { id: string; name: string; address?: string | null; email?: string | null; phone?: string | null; website?: string | null; establishedYear?: number | null; createdAt?: string };

const emptyForm = { name: "", address: "", email: "", phone: "", website: "", establishedYear: "" };

export default function SchoolsPage() {
  const { user } = useAuth();
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<School | null>(null);

  useEffect(() => { const t = setTimeout(() => { setPage(1); setQ(search.trim()); }, 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      if (user.role === "ADMIN") {
        const qs = new URLSearchParams({ page: String(page), limit: "10" });
        if (q) qs.set("search", q);
        const res = await api<{ schools: School[]; meta?: { total?: number; totalPages?: number } }>(`/api/schools?${qs.toString()}`);
        setSchools(res.schools || []);
        setTotal(res.meta?.total ?? (res.schools || []).length);
        setTotalPages(res.meta?.totalPages ?? 1);
      } else if (user.role === "SCHOOL_ADMIN" && user.schoolId) {
        const school = await api<School>(`/api/schools/${user.schoolId}`);
        setSchools([school]);
        setTotal(1); setTotalPages(1);
      } else {
        setSchools([]); setTotal(0); setTotalPages(1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load schools.");
    } finally {
      setLoading(false);
    }
  }, [user, page, q]);

  useEffect(() => { const t = setTimeout(() => { void load(); }, 0); return () => clearTimeout(t); }, [load]);

  function openCreate() { setEditingId(null); setForm(emptyForm); setFormError(null); setShowForm(true); }
  function openEdit(s: School) {
    setEditingId(s.id);
    setForm({ name: s.name || "", address: s.address || "", email: s.email || "", phone: s.phone || "", website: s.website || "", establishedYear: s.establishedYear ? String(s.establishedYear) : "" });
    setFormError(null); setShowForm(true);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setFormError(null);
    try {
      const payload: Record<string, unknown> = { name: form.name.trim(), address: form.address.trim(), email: form.email.trim(), phone: form.phone.trim() };
      if (form.website.trim()) payload.website = form.website.trim();
      if (form.establishedYear.trim()) payload.establishedYear = Number(form.establishedYear);
      if (editingId) await api(`/api/schools/${editingId}`, { method: "PUT", body: JSON.stringify(payload) });
      else await api("/api/schools", { method: "POST", body: JSON.stringify(payload) });
      setShowForm(false); setEditingId(null); setForm(emptyForm);
      await load();
    } catch (e) { setFormError(e instanceof Error ? e.message : "Failed to save school."); }
    finally { setSaving(false); }
  }

  async function onDelete() {
    if (!confirmDelete) return;
    try { await api(`/api/schools/${confirmDelete.id}`, { method: "DELETE" }); setConfirmDelete(null); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to delete school."); }
  }

  const canCreate = user?.role === "ADMIN";
  const canEdit = user?.role === "ADMIN" || user?.role === "SCHOOL_ADMIN";
  const canDelete = user?.role === "ADMIN";

  return (
    <RoleGate allow={["ADMIN", "SCHOOL_ADMIN"]}>
      <div className="space-y-6">
        <PageHeader title="Schools" description={user?.role === "ADMIN" ? "Manage schools registered on the platform." : "Your school details."} action={
          <div className="flex items-center gap-2">
            {user?.role === "ADMIN" ? <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search schools" className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 sm:w-64" /> : null}
            {canCreate ? <button onClick={openCreate} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">Add school</button> : null}
          </div>
        } />

        {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        {showForm ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div><h2 className="text-base font-semibold text-zinc-950">{editingId ? "Edit school" : "Add school"}</h2><p className="mt-1 text-sm text-zinc-600">Enter the school details below.</p></div>
              <button onClick={() => { setShowForm(false); setEditingId(null); }} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50">Cancel</button>
            </div>
            {formError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div> : null}
            <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Name *</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Email *</span><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm sm:col-span-2"><span className="mb-1.5 block font-medium text-zinc-800">Address *</span><input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Phone *</span><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Website</span><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://..." className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Established year</span><input value={form.establishedYear} onChange={(e) => setForm({ ...form, establishedYear: e.target.value })} placeholder="e.g. 2005" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <div className="sm:col-span-2 flex items-center gap-3"><button type="submit" disabled={saving} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{saving ? "Saving..." : editingId ? "Save changes" : "Create school"}</button><button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button></div>
            </form>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600"><tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Address</th><th className="px-4 py-3 font-medium">Contact</th><th className="px-4 py-3 font-medium">Created</th>{(canEdit || canDelete) ? <th className="px-4 py-3 font-medium text-right">Actions</th> : null}</tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? (<tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>Loading schools...</td></tr>) : schools.length === 0 ? (<tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>No schools found.</td></tr>) : (schools.map((s) => (
                  <tr key={s.id} className="text-zinc-700">
                    <td className="px-4 py-3"><div className="font-medium text-zinc-900">{s.name}</div></td>
                    <td className="px-4 py-3">{s.address || "—"}</td>
                    <td className="px-4 py-3"><div>{s.email || "—"}</div><div className="text-xs text-zinc-500">{s.phone || ""}</div></td>
                    <td className="px-4 py-3 text-zinc-500">{formatDate(s.createdAt)}</td>
                    {(canEdit || canDelete) ? (<td className="px-4 py-3"><div className="flex justify-end gap-2">{canEdit ? <button onClick={() => openEdit(s)} className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Edit</button> : null}{canDelete ? <button onClick={() => setConfirmDelete(s)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button> : null}</div></td>) : null}
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>

        {user?.role === "SCHOOL_ADMIN" ? (<p className="text-xs text-zinc-500">Showing your school details.</p>) : null}

        <ConfirmDialog
          open={!!confirmDelete}
          title="Delete school"
          message={confirmDelete ? `Delete "${confirmDelete.name}"? This action cannot be undone.` : ""}
          confirmLabel="Delete"
          tone="danger"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => void onDelete()}
        />
      </div>
    </RoleGate>
  );
}
