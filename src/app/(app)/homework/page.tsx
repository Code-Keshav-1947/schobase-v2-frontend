"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { ConfirmDialog } from "@/components/confirm-dialog";

type ClassItem = { id: string; name: string };
type MySubmission = { id: string; completedAt?: string | null; note?: string | null } | null;
type PendingAsset = { publicId: string; resourceType: string; url: string };
type HomeworkItem = {
  id: string;
  title: string;
  description?: string | null;
  dueDate?: string | null;
  resourceUrl?: string | null;
  classId: string;
  createdAt?: string;
  class?: { id: string; name: string };
  mySubmission?: MySubmission;
};

type HomeworkResponse = { homeworks: HomeworkItem[]; meta?: { total?: number; totalPages?: number } };

const empty = { title: "", description: "", classId: "", dueDate: "", resourceUrl: "" };

function toDateInput(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

function attachmentKind(url: string): "image" | "pdf" | "video" | "file" {
  const clean = url.split("?")[0].split("#")[0].toLowerCase();
  const ext = clean.match(/\.([a-z0-9]+)$/)?.[1] || "";
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "gif", "webp", "avif", "svg", "bmp"].includes(ext) || clean.includes("/image/upload/")) return "image";
  if (["mp4", "webm", "mov", "m4v"].includes(ext) || clean.includes("/video/upload/")) return "video";
  return "file";
}

// Cloudinary can render a PDF page as an image (works even where embedded PDF viewers are blocked).
function pdfPreviewUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === "res.cloudinary.com" && u.pathname.includes("/image/upload/")) {
      const path = u.pathname
        .replace("/image/upload/", "/image/upload/pg_1/")
        .replace(/\.pdf$/i, ".jpg");
      return u.origin + path + u.search;
    }
  } catch {
    // not a URL; ignore
  }
  return null;
}

function attachmentName(url: string) {
  try {
    const path = new URL(url).pathname;
    const last = decodeURIComponent(path.split("/").filter(Boolean).pop() || "");
    return last || "Attachment";
  } catch {
    return "Attachment";
  }
}

function AttachmentPreview({ url, onRemove }: { url: string; onRemove?: () => void }) {
  const kind = attachmentKind(url);
  const name = attachmentName(url);
  const pdfPreview = kind === "pdf" ? pdfPreviewUrl(url) : null;
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200 bg-white">
      {kind === "image" ? (
        <a href={url} target="_blank" rel="noreferrer" className="block bg-zinc-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={name} className="max-h-64 w-full object-contain" loading="lazy" />
        </a>
      ) : kind === "video" ? (
        <video src={url} controls className="max-h-64 w-full bg-black" />
      ) : kind === "pdf" ? (
        pdfPreview ? (
          <a href={url} target="_blank" rel="noreferrer" className="block bg-zinc-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pdfPreview} alt={`${name} - first page`} className="max-h-72 w-full object-contain" loading="lazy" />
          </a>
        ) : (
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[11px] font-semibold text-red-600">PDF</span>
            <span className="min-w-0 flex-1 truncate text-sm text-zinc-800">{name}</span>
            <a href={url} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-medium text-zinc-800 underline underline-offset-2">Open</a>
          </div>
        )
      ) : (
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-[11px] font-semibold text-zinc-600">FILE</span>
          <span className="min-w-0 flex-1 truncate text-sm text-zinc-800">{name}</span>
          <a href={url} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-medium text-zinc-800 underline underline-offset-2">Open</a>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-zinc-100 px-4 py-2">
        <a href={url} target="_blank" rel="noreferrer" className="min-w-0 truncate text-xs text-zinc-600 hover:text-zinc-900">{name}</a>
        {onRemove ? (
          <button type="button" onClick={onRemove} className="shrink-0 text-xs font-medium text-zinc-500 hover:text-red-600">Remove</button>
        ) : null}
      </div>
    </div>
  );
}

export default function HomeworkPage() {
  const { user } = useAuth();
  const isStaff = user?.role === "ADMIN" || user?.role === "SCHOOL_ADMIN" || user?.role === "TEACHER";
  const isStudent = user?.role === "STUDENT";

  const [items, setItems] = useState<HomeworkItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [filterClassId, setFilterClassId] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<HomeworkItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [confirmDelete, setConfirmDelete] = useState<HomeworkItem | null>(null);
  const [savingSubmissionId, setSavingSubmissionId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingAsset, setPendingAsset] = useState<PendingAsset | null>(null);

  useEffect(() => { const t = setTimeout(() => { setPage(1); setQ(search.trim()); }, 300); return () => clearTimeout(t); }, [search]);

  const loadClasses = useCallback(async () => {
    if (!user || !isStaff) return;
    try {
      if (user.role === "ADMIN") {
        const res = await api<{ classes: ClassItem[] }>("/api/classes?page=1&limit=100");
        setClasses(res.classes || []);
      } else {
        if (!user.schoolId) { setClasses([]); return; }
        const res = await api<{ classes: ClassItem[] }>(`/api/classes/school/${user.schoolId}?page=1&limit=100`);
        setClasses(res.classes || []);
      }
    } catch {
      setClasses([]);
    }
  }, [user, isStaff]);

  useEffect(() => { const t = setTimeout(() => { void loadClasses(); }, 0); return () => clearTimeout(t); }, [loadClasses]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "10" });
      if (q) qs.set("search", q);
      if (filterClassId && isStaff) qs.set("classId", filterClassId);
      const res = await api<HomeworkResponse>(`/api/homework?${qs.toString()}`);
      setItems(res.homeworks || []);
      setTotal(res.meta?.total ?? (res.homeworks || []).length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load homework.");
      setItems([]);
    } finally { setLoading(false); }
  }, [user, page, q, filterClassId, isStaff]);

  useEffect(() => { const t = setTimeout(() => { void load(); }, 0); return () => clearTimeout(t); }, [load]);

  const className = useCallback((classId: string, fallback?: string) => {
    return classes.find((c) => c.id === classId)?.name || fallback || "Class";
  }, [classes]);

  async function deleteUploadedAsset(asset: PendingAsset) {
    try {
      await api("/api/uploads/homework-attachment", {
        method: "DELETE",
        body: JSON.stringify({ publicId: asset.publicId, resourceType: asset.resourceType }),
      });
    } catch {
      // Best-effort cleanup: if this fails the asset simply stays in Cloudinary.
    }
  }

  function discardPendingAsset() {
    const pending = pendingAsset;
    if (!pending) return;
    setPendingAsset(null);
    void deleteUploadedAsset(pending);
  }

  function closeForm() {
    discardPendingAsset();
    setEditing(null);
    setForm(empty);
    setFormError(null);
    setUploadError(null);
    setShowForm(false);
  }

  function openCreate() {
    discardPendingAsset();
    setEditing(null);
    setForm({ ...empty, classId: filterClassId || classes[0]?.id || "" });
    setFormError(null);
    setUploadError(null);
    setShowForm(true);
  }
  function openEdit(h: HomeworkItem) {
    discardPendingAsset();
    setEditing(h);
    setForm({ title: h.title || "", description: h.description || "", classId: h.classId || "", dueDate: toDateInput(h.dueDate), resourceUrl: h.resourceUrl || "" });
    setFormError(null);
    setUploadError(null);
    setShowForm(true);
  }

  async function onUploadFile(file: File | null) {
    if (!file) return;
    setUploadError(null);
    if (file.size > 7 * 1024 * 1024) {
      setUploadError("File is too large. Please upload a file up to 7 MB.");
      return;
    }
    setUploading(true);
    try {
      const fileData = await readFileAsDataUrl(file);
      const res = await api<{ url: string; publicId: string; resourceType: string }>("/api/uploads/homework-attachment", {
        method: "POST",
        body: JSON.stringify({ fileName: file.name, fileData }),
      });
      const previous = pendingAsset;
      setPendingAsset({ publicId: res.publicId, resourceType: res.resourceType, url: res.url });
      setForm((prev) => ({ ...prev, resourceUrl: res.url }));
      if (previous && previous.url !== res.url) void deleteUploadedAsset(previous);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Failed to upload file.");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true); setFormError(null);
    try {
      if (!form.classId) throw new Error("Please select a class.");
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        classId: form.classId,
        dueDate: form.dueDate || null,
        resourceUrl: form.resourceUrl.trim() || null,
      };
      if (editing) {
        await api(`/api/homework/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await api("/api/homework", { method: "POST", body: JSON.stringify(payload) });
      }
      // The uploaded asset is now referenced by the saved homework, so keep it.
      // If the URL was changed manually, remove the unused upload.
      if (pendingAsset) {
        if (pendingAsset.url === form.resourceUrl.trim()) {
          setPendingAsset(null);
        } else {
          discardPendingAsset();
        }
      }
      setShowForm(false);
      setEditing(null);
      setForm(empty);
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to save homework.");
    } finally { setSaving(false); }
  }

  async function onDelete() {
    if (!confirmDelete) return;
    try {
      await api(`/api/homework/${confirmDelete.id}`, { method: "DELETE" });
      setConfirmDelete(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete homework.");
    }
  }

  async function toggleDone(h: HomeworkItem) {
    if (!isStudent) return;
    setSavingSubmissionId(h.id);
    try {
      const completed = !h.mySubmission?.completedAt;
      const sub = await api<MySubmission>(`/api/homework/${h.id}/submission`, {
        method: "POST",
        body: JSON.stringify({ completed }),
      });
      setItems((prev) => prev.map((it) => it.id === h.id ? { ...it, mySubmission: sub } : it));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update homework status.");
    } finally {
      setSavingSubmissionId(null);
    }
  }

  const visibleCountText = useMemo(() => `${total} total`, [total]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Homework"
        description={isStaff ? "Create and manage homework for your classes." : "Homework assigned to your class."}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search homework" className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 sm:w-56" />
            {isStaff ? (
              <select value={filterClassId} onChange={(e) => { setPage(1); setFilterClassId(e.target.value); }} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm">
                <option value="">All classes</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : null}
            {isStaff ? <button onClick={() => { if (showForm && !editing) closeForm(); else openCreate(); }} className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">{showForm && !editing ? "Close" : "Add homework"}</button> : null}
          </div>
        }
      />

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      {showForm && isStaff ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-zinc-950">{editing ? "Edit homework" : "Add homework"}</h2>
          <p className="mt-1 text-sm text-zinc-600">{editing ? "Update homework details." : "Create homework for a class. Students in the class will be notified."}</p>
          {formError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div> : null}
          <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium text-zinc-800">Title *</span>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Class *</span>
              <select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                <option value="">Select a class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Due date (optional)</span>
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <div className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium text-zinc-800">Attachment (optional)</span>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-xs text-zinc-500">Upload file (Cloudinary)</span>
                  <input
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"
                    disabled={uploading}
                    onChange={(e) => { const f = e.target.files?.[0] || null; void onUploadFile(f); e.currentTarget.value = ""; }}
                    className="block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-zinc-800"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-xs text-zinc-500">Or paste a link</span>
                  <input type="url" value={form.resourceUrl} onChange={(e) => setForm({ ...form, resourceUrl: e.target.value })} placeholder="https://..." className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
                </label>
              </div>
              {uploading ? <p className="mt-2 text-xs text-zinc-600">Uploading file...</p> : null}
              {uploadError ? <p className="mt-2 text-xs text-red-600">{uploadError}</p> : null}
              {form.resourceUrl ? (
                <AttachmentPreview
                  url={form.resourceUrl}
                  onRemove={() => {
                    if (pendingAsset?.url === form.resourceUrl) discardPendingAsset();
                    setForm({ ...form, resourceUrl: "" });
                  }}
                />
              ) : null}
            </div>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium text-zinc-800">Description (optional)</span>
              <textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <div className="sm:col-span-2 flex items-center gap-3">
              <button type="submit" disabled={saving || uploading} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">{saving ? "Saving..." : editing ? "Save changes" : "Create homework"}</button>
              <button type="button" onClick={closeForm} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-100 px-5 py-3 text-sm text-zinc-600">{visibleCountText}</div>
        <div className="divide-y divide-zinc-100">
          {loading ? (
            <div className="px-5 py-8 text-sm text-zinc-500">Loading homework...</div>
          ) : items.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-zinc-900">No homework found</p>
              <p className="mt-1 text-sm text-zinc-600">{isStaff ? "Create homework for a class to get started." : "There is no homework for your class right now."}</p>
            </div>
          ) : items.map((h) => {
            const done = !!h.mySubmission?.completedAt;
            return (
              <div key={h.id} className="px-5 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-zinc-950">{h.title}</p>
                      <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700">{className(h.classId, h.class?.name)}</span>
                      {isStudent ? (
                        <span className={`rounded-md px-2 py-0.5 text-[11px] ${done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{done ? "Done" : "To do"}</span>
                      ) : null}
                    </div>
                    {h.description ? <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-zinc-600">{h.description}</p> : null}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                      <span>Due: {h.dueDate ? formatDate(h.dueDate) : "No due date"}</span>
                      <span>Posted: {formatDate(h.createdAt)}</span>
                    </div>
                    {h.resourceUrl ? <AttachmentPreview url={h.resourceUrl} /> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isStudent ? (
                      <button onClick={() => void toggleDone(h)} disabled={savingSubmissionId === h.id} className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-60 ${done ? "border-zinc-300 text-zinc-700 hover:bg-zinc-50" : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}>
                        {savingSubmissionId === h.id ? "Saving..." : done ? "Mark as not done" : "Mark as done"}
                      </button>
                    ) : null}
                    {isStaff ? (
                      <>
                        <button onClick={() => openEdit(h)} className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Edit</button>
                        <button onClick={() => setConfirmDelete(h)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete homework"
        message={confirmDelete ? `Delete "${confirmDelete.title}"? This action cannot be undone.` : ""}
        confirmLabel="Delete"
        tone="danger"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
