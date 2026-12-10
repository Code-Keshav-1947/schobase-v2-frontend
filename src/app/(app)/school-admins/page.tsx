"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { RoleGate } from "@/components/role-gate";

type Person = { id: string; schoolId?: string; createdAt?: string; user?: { username?: string; email?: string; role?: string } };
type School = { id: string; name: string };

export default function SchoolAdminsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Person[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({ username: "", email: "", password: "", schoolId: "" });

  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams({ page: "1", limit: "50" });
      if (q) qs.set("search", q);
      const res = await api<{ schoolAdmins: Person[] }>(`/api/school-admins?${qs.toString()}`);
      setItems(res.schoolAdmins || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load school admins.");
    } finally { setLoading(false); }
  }, [user, q]);

  useEffect(() => { const t = setTimeout(() => { void load(); }, 0); return () => clearTimeout(t); }, [load]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    api<{ schools: School[] }>("/api/schools?limit=100&page=1").then((r) => setSchools(r.schools || [])).catch(() => {});
  }, [user]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true); setFormError(null);
    try {
      const schoolId = user.role === "ADMIN" ? form.schoolId : (user.schoolId || "");
      if (!schoolId) throw new Error("School is required.");
      await api("/api/school-admins", { method: "POST", body: JSON.stringify({ username: form.username.trim(), email: form.email.trim(), password: form.password, schoolId }) });
      setForm({ username: "", email: "", password: "", schoolId: "" });
      setShowForm(false);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to create school admin.");
    } finally { setSaving(false); }
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this school admin? This will also remove their user account.")) return;
    try { await api(`/api/school-admins/${id}`, { method: "DELETE" }); await load(); }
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
            {canCreate ? <button onClick={() => { setShowForm((v)=>!v); setFormError(null); }} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">{showForm ? "Close" : "Add school admin"}</button> : null}
          </div>
        } />
        {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        {showForm && canCreate ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-zinc-950">Add school admin</h2>
            <p className="mt-1 text-sm text-zinc-600">Create a school admin account and profile.</p>
            {formError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div> : null}
            <form onSubmit={onCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Username *</span><input required value={form.username} onChange={(e)=>setForm({...form,username:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Email *</span><input required type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">Password *</span><input required type="password" minLength={6} value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" /></label>
              <label className="block text-sm"><span className="mb-1.5 block font-medium text-zinc-800">School *</span>
                <select required value={form.schoolId} onChange={(e)=>setForm({...form,schoolId:e.target.value})} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                  <option value="">Select a school</option>
                  {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <div className="sm:col-span-2 flex items-center gap-3">
                <button type="submit" disabled={saving} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{saving ? "Creating..." : "Create school admin"}</button>
                <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
              </div>
            </form>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600"><tr>
                <th className="px-4 py-3 font-medium">Admin</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">School ID</th><th className="px-4 py-3 font-medium">Created</th>{canDelete ? <th className="px-4 py-3 font-medium text-right">Actions</th> : null}
              </tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>Loading school admins...</td></tr>
                : items.length === 0 ? <tr><td className="px-4 py-6 text-zinc-500" colSpan={5}>No school admins found.</td></tr>
                : items.map((a) => (
                  <tr key={a.id} className="text-zinc-700">
                    <td className="px-4 py-3"><div className="font-medium text-zinc-900">{a.user?.username || "—"}</div><div className="font-mono text-xs text-zinc-500">{a.id}</div></td>
                    <td className="px-4 py-3">{a.user?.email || "—"}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-600">{a.schoolId || "—"}</td>
                    <td className="px-4 py-3 text-zinc-500">{formatDate(a.createdAt)}</td>
                    {canDelete ? <td className="px-4 py-3 text-right"><button onClick={() => void onDelete(a.id)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button></td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {!canCreate ? <p className="text-xs text-zinc-500">Read view. Only platform admins can create or delete school admin accounts.</p> : null}
      </div>
    </RoleGate>
  );
}
