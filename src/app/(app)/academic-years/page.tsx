"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Year = { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean; schoolId: string; _count?: { terms?: number; classes?: number } };
type Term = { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean; academicYearId: string };

function fmtDate(v?: string | null) { if (!v) return "—"; const d = new Date(v); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(); }
function toInputDate(v?: string | null) { if (!v) return ""; const d = new Date(v); if (Number.isNaN(d.getTime())) return ""; return d.toISOString().slice(0, 10); }

export default function AcademicYearsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [years, setYears] = useState<Year[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [selectedYearId, setSelectedYearId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);

  const [schoolId, setSchoolId] = useState(user?.schoolId || "");
  const [schools, setSchools] = useState<{ id: string; name: string }[]>([]);

  const [yearForm, setYearForm] = useState({ name: "", startDate: "", endDate: "", isCurrent: false });
  const [termForm, setTermForm] = useState({ name: "", startDate: "", endDate: "", isCurrent: false });
  const [editingYearId, setEditingYearId] = useState<string | null>(null);
  const [editingTermId, setEditingTermId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: "year" | "term"; id: string; name: string } | null>(null);

  const effectiveSchoolId = isAdmin ? schoolId : (user?.schoolId || "");

  useEffect(() => {
    if (!isAdmin) return;
    (async () => { try { const r = await api<{ schools: { id: string; name: string }[] }>("/api/schools?page=1&limit=100"); setSchools(r.schools || []); } catch { setSchools([]); } })();
  }, [isAdmin]);

  const loadYears = useCallback(async () => {
    if (!effectiveSchoolId) {
      setYears([]);
      setSelectedYearId("");
      setLoading(false);
      return;
    }
    setLoading(true); setError(null);
    try {
      const r = await api<{ academicYears: Year[]; meta?: { total?: number; totalPages?: number } }>(`/api/academic/years?schoolId=${encodeURIComponent(effectiveSchoolId)}&page=${page}&limit=10`);
      const list = r.academicYears || [];
      setYears(list);
      setTotal(r.meta?.total ?? list.length);
      setTotalPages(r.meta?.totalPages ?? 1);
      setSelectedYearId((prev) => (prev && list.some((y) => y.id === prev)) ? prev : (list[0]?.id || ""));
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load academic years."); setYears([]); }
    finally { setLoading(false); }
  }, [effectiveSchoolId, page]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (!effectiveSchoolId) {
        setYears([]);
        setSelectedYearId("");
        setLoading(false);
        return;
      }
      setLoading(true); setError(null);
      try {
        const r = await api<{ academicYears: Year[]; meta?: { total?: number; totalPages?: number } }>(`/api/academic/years?schoolId=${encodeURIComponent(effectiveSchoolId)}&page=${page}&limit=10`);
        if (cancelled) return;
        const list = r.academicYears || [];
        setYears(list);
        setTotal(r.meta?.total ?? list.length);
        setTotalPages(r.meta?.totalPages ?? 1);
        setSelectedYearId((prev) => (prev && list.some((y) => y.id === prev)) ? prev : (list[0]?.id || ""));
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load academic years.");
        setYears([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [effectiveSchoolId, page]);

  const loadTerms = useCallback(async () => {
    if (!selectedYearId) {
      setTerms([]);
      return;
    }
    try { const r = await api<{ terms: Term[] }>(`/api/academic/terms?academicYearId=${encodeURIComponent(selectedYearId)}&page=1&limit=50`); setTerms(r.terms || []); }
    catch { setTerms([]); }
  }, [selectedYearId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (!selectedYearId) {
        setTerms([]);
        return;
      }
      try {
        const r = await api<{ terms: Term[] }>(`/api/academic/terms?academicYearId=${encodeURIComponent(selectedYearId)}&page=1&limit=50`);
        if (!cancelled) setTerms(r.terms || []);
      } catch {
        if (!cancelled) setTerms([]);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedYearId]);

  const selectedYear = useMemo(() => years.find((y) => y.id === selectedYearId) || null, [years, selectedYearId]);

  async function saveYear(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveSchoolId) return;
    setBusy(true); setError(null); setMsg(null);
    try {
      const payload = { ...yearForm, schoolId: effectiveSchoolId };
      if (editingYearId) await api(`/api/academic/years/${editingYearId}`, { method: "PUT", body: JSON.stringify({ name: yearForm.name, startDate: yearForm.startDate, endDate: yearForm.endDate, isCurrent: yearForm.isCurrent }) });
      else await api("/api/academic/years", { method: "POST", body: JSON.stringify(payload) });
      setYearForm({ name: "", startDate: "", endDate: "", isCurrent: false }); setEditingYearId(null); setMsg("Academic year saved."); await loadYears();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to save academic year."); } finally { setBusy(false); }
  }

  async function saveTerm(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveSchoolId || !selectedYearId) return;
    setBusy(true); setError(null); setMsg(null);
    try {
      const payload = { ...termForm, schoolId: effectiveSchoolId, academicYearId: selectedYearId };
      if (editingTermId) await api(`/api/academic/terms/${editingTermId}`, { method: "PUT", body: JSON.stringify({ name: termForm.name, startDate: termForm.startDate, endDate: termForm.endDate, isCurrent: termForm.isCurrent }) });
      else await api("/api/academic/terms", { method: "POST", body: JSON.stringify(payload) });
      setTermForm({ name: "", startDate: "", endDate: "", isCurrent: false }); setEditingTermId(null); setMsg("Term saved."); await loadTerms(); await loadYears();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to save term."); } finally { setBusy(false); }
  }

  async function onConfirmDelete() {
    if (!confirmDelete) return;
    setError(null); setMsg(null);
    try {
      if (confirmDelete.kind === "year") {
        await api(`/api/academic/years/${confirmDelete.id}`, { method: "DELETE" });
        if (selectedYearId === confirmDelete.id) setSelectedYearId("");
        setMsg("Academic year deleted.");
      } else {
        await api(`/api/academic/terms/${confirmDelete.id}`, { method: "DELETE" });
        setMsg("Term deleted.");
      }
      setConfirmDelete(null);
      await loadYears();
      await loadTerms();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to delete."); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Academic years" description="Define school years and terms so classes, attendance, homework, and fees can be tracked by session." />
      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {msg ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{msg}</div> : null}

      {isAdmin ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">School</span>
            <select value={schoolId} onChange={(e) => { setSchoolId(e.target.value); setSelectedYearId(""); setPage(1); }} className="w-full max-w-md rounded-xl border border-zinc-300 px-3 py-2.5 text-sm">
              <option value="">Select school</option>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-zinc-950">{editingYearId ? "Edit academic year" : "Create academic year"}</h2>
          <form onSubmit={saveYear} className="mt-4 space-y-3">
            <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Name</span><input value={yearForm.name} onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })} placeholder="e.g. 2026-2027" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm" required /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Start date</span><input type="date" value={yearForm.startDate} onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm" required /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">End date</span><input type="date" value={yearForm.endDate} onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm" required /></label>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700"><input type="checkbox" checked={yearForm.isCurrent} onChange={(e) => setYearForm({ ...yearForm, isCurrent: e.target.checked })} />Set as current year</label>
            <div className="flex gap-2">
              <button disabled={busy || !effectiveSchoolId} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{busy ? "Saving..." : editingYearId ? "Update year" : "Create year"}</button>
              {editingYearId ? <button type="button" onClick={() => { setEditingYearId(null); setYearForm({ name: "", startDate: "", endDate: "", isCurrent: false }); }} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm">Cancel</button> : null}
            </div>
          </form>

          <div className="mt-6 overflow-hidden rounded-xl border border-zinc-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600"><tr><th className="px-4 py-3 font-medium">Year</th><th className="px-4 py-3 font-medium">Dates</th><th className="px-4 py-3 font-medium">Actions</th></tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={3}>Loading...</td></tr>
                : years.length === 0 ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={3}>No academic years yet.</td></tr>
                : years.map((y) => (
                  <tr key={y.id} className={`text-zinc-700 ${selectedYearId === y.id ? "bg-zinc-50" : ""}`}>
                    <td className="px-4 py-3"><button onClick={() => setSelectedYearId(y.id)} className="text-left"><div className="font-medium text-zinc-900">{y.name} {y.isCurrent ? <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800">Current</span> : null}</div><div className="text-xs text-zinc-500">{y._count?.terms ?? 0} terms · {y._count?.classes ?? 0} classes</div></button></td>
                    <td className="px-4 py-3 text-xs text-zinc-600">{fmtDate(y.startDate)} – {fmtDate(y.endDate)}</td>
                    <td className="px-4 py-3"><div className="flex gap-2"><button onClick={() => { setEditingYearId(y.id); setYearForm({ name: y.name, startDate: toInputDate(y.startDate), endDate: toInputDate(y.endDate), isCurrent: y.isCurrent }); }} className="text-xs font-medium text-zinc-700 hover:underline">Edit</button><button onClick={() => setConfirmDelete({ kind: "year", id: y.id, name: y.name })} className="text-xs font-medium text-red-600 hover:underline">Delete</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-zinc-950">{editingTermId ? "Edit term" : "Create term"}</h2>
          <p className="mt-1 text-sm text-zinc-600">{selectedYear ? `For ${selectedYear.name}` : "Select an academic year first."}</p>
          <form onSubmit={saveTerm} className="mt-4 space-y-3">
            <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Name</span><input value={termForm.name} onChange={(e) => setTermForm({ ...termForm, name: e.target.value })} placeholder="e.g. Term 1" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm" required disabled={!selectedYearId} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Start date</span><input type="date" value={termForm.startDate} onChange={(e) => setTermForm({ ...termForm, startDate: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm" required disabled={!selectedYearId} /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">End date</span><input type="date" value={termForm.endDate} onChange={(e) => setTermForm({ ...termForm, endDate: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm" required disabled={!selectedYearId} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-700"><input type="checkbox" checked={termForm.isCurrent} onChange={(e) => setTermForm({ ...termForm, isCurrent: e.target.checked })} disabled={!selectedYearId} />Set as current term</label>
            <div className="flex gap-2">
              <button disabled={busy || !selectedYearId} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{busy ? "Saving..." : editingTermId ? "Update term" : "Create term"}</button>
              {editingTermId ? <button type="button" onClick={() => { setEditingTermId(null); setTermForm({ name: "", startDate: "", endDate: "", isCurrent: false }); }} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm">Cancel</button> : null}
            </div>
          </form>

          <div className="mt-6 overflow-hidden rounded-xl border border-zinc-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600"><tr><th className="px-4 py-3 font-medium">Term</th><th className="px-4 py-3 font-medium">Dates</th><th className="px-4 py-3 font-medium">Actions</th></tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {!selectedYearId ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={3}>Select an academic year.</td></tr>
                : terms.length === 0 ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={3}>No terms yet.</td></tr>
                : terms.map((t) => (
                  <tr key={t.id} className="text-zinc-700">
                    <td className="px-4 py-3 font-medium text-zinc-900">{t.name} {t.isCurrent ? <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800">Current</span> : null}</td>
                    <td className="px-4 py-3 text-xs text-zinc-600">{fmtDate(t.startDate)} – {fmtDate(t.endDate)}</td>
                    <td className="px-4 py-3"><div className="flex gap-2"><button onClick={() => { setEditingTermId(t.id); setTermForm({ name: t.name, startDate: toInputDate(t.startDate), endDate: toInputDate(t.endDate), isCurrent: t.isCurrent }); }} className="text-xs font-medium text-zinc-700 hover:underline">Edit</button><button onClick={() => setConfirmDelete({ kind: "term", id: t.id, name: t.name })} className="text-xs font-medium text-red-600 hover:underline">Delete</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title={confirmDelete?.kind === "year" ? "Delete academic year" : "Delete term"}
        message={confirmDelete?.kind === "year"
          ? `Delete "${confirmDelete.name}"? Linked classes and records will keep their data but lose the year link.`
          : confirmDelete ? `Delete "${confirmDelete.name}"? This action cannot be undone.` : ""}
        confirmLabel="Delete"
        tone="danger"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void onConfirmDelete()}
      />
    </div>
  );
}