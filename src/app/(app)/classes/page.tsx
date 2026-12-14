"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";
import { Pagination } from "@/components/pagination";
import { ConfirmDialog } from "@/components/confirm-dialog";

type ClassItem = { id: string; name: string; schoolId?: string; academicYearId?: string | null; academicYear?: { id: string; name: string } | null; createdAt?: string };
type School = { id: string; name: string };
type AcademicYear = { id: string; name: string; isCurrent?: boolean };
const empty = { name: "", schoolId: "", academicYearId: "" };

export default function ClassesPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<ClassItem[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ClassItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [confirmDelete, setConfirmDelete] = useState<ClassItem | null>(null);

  useEffect(() => { const t = setTimeout(() => { setPage(1); setQ(search.trim()); }, 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "10" });
      if (q) qs.set("search", q);
      let path = `/api/classes?${qs.toString()}`;
      if (user.role !== "ADMIN") {
        if (!user.schoolId) { setItems([]); setError("Your account is missing school scope. Please sign in again."); return; }
        path = `/api/classes/school/${user.schoolId}?${qs.toString()}`;
      }
      const res = await api<{ classes: ClassItem[]; meta?: { total?: number; totalPages?: number } }>(path);
      setItems(res.classes || []);
      setTotal(res.meta?.total ?? (res.classes || []).length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load classes.");
    } finally { setLoading(false); }
  }, [user, q, page]);

  useEffect(() => { const t = setTimeout(() => { void load(); }, 0); return () => clearTimeout(t); }, [load]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    api<{ schools: School[] }>("/api/schools?limit=100&page=1").then((r) => setSchools(r.schools || [])).catch(() => {});
  }, [user]);

  useEffect(() => {
    const schoolId = user?.role === "ADMIN" ? (form.schoolId || "") : (user?.schoolId || "");
    if (!user || !schoolId) return;
    let cancelled = false;
    api<{ academicYears: AcademicYear[] }>(`/api/academic/years?schoolId=${encodeURIComponent(schoolId)}&page=1&limit=100`)
      .then((r) => { if (!cancelled) setAcademicYears(r.academicYears || []); })
      .catch(() => { if (!cancelled) setAcademicYears([]); });
    return () => { cancelled = true; };
  }, [user, form.schoolId]);

  const visibleAcademicYears = (user?.role === "ADMIN" ? (form.schoolId || "") : (user?.schoolId || "")) ? academicYears : [];

  function openCreate() { setEditing(null); setForm(empty); setFormError(null); setShowForm(true); }
  function openEdit(c: ClassItem) { setEditing(c); setForm({ name: c.name || "", schoolId: c.schoolId || "", academicYearId: c.academicYearId || "" }); setFormError(null); setShowForm(true); }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true); setFormError(null);
    try {
      const schoolId = user.role === "ADMIN" ? form.schoolId : (user.schoolId || "");
      if (!schoolId) throw new Error("School is required.");
      if (editing) {
        const payload: Record<string, unknown> = { schoolId };
        if (form.name.trim() && form.name.trim() !== editing.name) payload.name = form.name.trim();
        if ((form.academicYearId || "") !== (editing.academicYearId || "")) payload.academicYearId = form.academicYearId || null;
        if (Object.keys(payload).length === 1 && !payload.name && (form.academicYearId || "") === (editing.academicYearId || "")) throw new Error("No changes to save.");
        await api(`/api/classes/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await api("/api/classes", { method: "POST", body: JSON.stringify({ name: form.name.trim(), schoolId, ...(form.academicYearId ? { academicYearId: form.academicYearId } : {}) }) });
      }
      setShowForm(false); setEditing(null); setForm(empty);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to save class.");
    } finally { setSaving(false); }
  }

  async function onDelete() {
    if (!confirmDelete) return;
    try { await api(`/api/classes/${confirmDelete.id}`, { method: "DELETE" }); setConfirmDelete(null); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to delete class."); }
  }

  return (
    <RoleGate allow={["ADMIN", "SCHOOL_ADMIN"]}>
      <div className="space-y-6">
        <PageHeader title="Classes" description="Classes in your scope." action={
          <div className="flex items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search class name" className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 sm:w-64" />
            <button onClick={() => { if (showForm && !editing) setShowForm(false); else openCreate(); }} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">{showForm && !editing ? "Close" : "Add class"}</button>
          </div>
        } />
        {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        {showForm ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-zinc-950">{editing ? "Edit class" : "Add class"}</h2>
            <p className="mt-1 text-sm text-zinc-600">{editing ? "Update class details." : "Create a new class."}</p>
            {formError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div> : null}
            <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Class name *</span><input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              {user?.role === "ADMIN" ? (
                <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">School *</span>
                  <select required value={form.schoolId} onChange={(e)=>setForm({...form,schoolId:e.target.value, academicYearId:""})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                    <option value="">Select a school</option>
                    {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
              ) : (
                <div className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">School</span><div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-zinc-700">{user?.schoolName || user?.schoolId || "Your school"}</div></div>
              )}
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Academic year</span>
                <select value={form.academicYearId} onChange={(e)=>setForm({...form,academicYearId:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                  <option value="">No academic year</option>
                  {visibleAcademicYears.map((y) => <option key={y.id} value={y.id}>{y.name}{y.isCurrent ? " (current)" : ""}</option>)}
                </select>
              </label>
              <div className="sm:col-span-2 flex items-center gap-3">
                <button type="submit" disabled={saving} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{saving ? "Saving..." : editing ? "Save changes" : "Create class"}</button>
                <button type="button" onClick={() => { setShowForm(false); setEditing(null); }} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
              </div>
            </form>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600"><tr>
                <th className="px-4 py-3 font-medium">Class</th><th className="px-4 py-3 font-medium">School</th><th className="px-4 py-3 font-medium">Academic year</th><th className="px-4 py-3 font-medium">Created</th><th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>Loading classes...</td></tr>
                : items.length === 0 ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>No classes found.</td></tr>
                : items.map((c) => (
                  <tr key={c.id} className="text-zinc-700">
                    <td className="px-4 py-3"><div className="font-medium text-zinc-900">{c.name}</div></td>
                    <td className="px-4 py-3 text-xs text-zinc-600">{schools.find(s=>s.id===c.schoolId)?.name || <span className="font-mono">{c.schoolId || "-"}</span>}</td>
                    <td className="px-4 py-3 text-zinc-600">{c.academicYear?.name || "—"}</td>
                    <td className="px-4 py-3 text-zinc-500">{formatDate(c.createdAt)}</td>
                    <td className="px-4 py-3"><div className="flex justify-end gap-2"><button onClick={() => openEdit(c)} className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Edit</button><button onClick={() => setConfirmDelete(c)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
        <ConfirmDialog
          open={!!confirmDelete}
          title="Delete class"
          message={confirmDelete ? `Delete "${confirmDelete.name}"? This will remove the class record.` : ""}
          confirmLabel="Delete"
          tone="danger"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => void onDelete()}
        />
      </div>
    </RoleGate>
  );
}
