"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { ConfirmDialog } from "@/components/confirm-dialog";

type FeeStatus = "UNPAID" | "PARTIAL" | "PAID";
type FeeCategory = "TUITION" | "TRANSPORT" | "OTHER";
type ClassItem = { id: string; name: string };
type StudentItem = { id: string; name: string; classId: string; user?: { username?: string; email?: string } };

type FeePayment = {
  id: string;
  feeId: string;
  amount: number;
  method: string;
  reference?: string | null;
  note?: string | null;
  paidAt: string;
  recordedByUser?: { id: string; username: string } | null;
};

type FeeItem = {
  id: string;
  title: string;
  description?: string | null;
  category: FeeCategory;
  billingMonth?: string | null;
  amount: number;
  paidAmount: number;
  balance: number;
  pending?: number;
  status: FeeStatus;
  dueDate?: string | null;
  classId?: string | null;
  studentId: string;
  createdAt?: string;
  student?: { id: string; name: string; user?: { username?: string; email?: string } };
  class?: { id: string; name: string } | null;
  school?: { id: string; name: string } | null;
  payments?: FeePayment[];
};

type CategoryTotals = { totalAmount: number; paidAmount: number; balance: number };
type FeeSummary = {
  totalAmount: number;
  paidAmount: number;
  pending?: number;
  balance: number;
  byCategory?: Record<FeeCategory, CategoryTotals>;
};
type FeesResponse = { fees: FeeItem[]; summary?: FeeSummary; meta?: { total?: number; totalPages?: number } };

type ReportFee = {
  id: string;
  title: string;
  category: FeeCategory;
  billingMonth?: string | null;
  amount: number;
  paidAmount: number;
  pending: number;
  status: FeeStatus;
};

type ReportRow = {
  student: { id: string; name: string; username?: string | null; email?: string | null };
  class?: { id: string; name: string } | null;
  feeCount: number;
  totalAmount: number;
  paidAmount: number;
  pending: number;
  months: string[];
  fees: ReportFee[];
};

type ReportResponse = {
  rows: ReportRow[];
  summary: { students: number; pendingFees: number; totalAmount: number; paidAmount: number; pending: number };
  filters: Record<string, string | null>;
};

type Receipt = { fee: FeeItem; payment: FeePayment };

const feeCategories: { value: FeeCategory; label: string }[] = [
  { value: "TUITION", label: "Tuition" },
  { value: "TRANSPORT", label: "Transport" },
  { value: "OTHER", label: "Other" },
];

const categoryStyles: Record<FeeCategory, string> = {
  TUITION: "bg-indigo-50 text-indigo-700",
  TRANSPORT: "bg-teal-50 text-teal-700",
  OTHER: "bg-zinc-100 text-zinc-700",
};

function categoryLabel(value: FeeCategory) {
  return feeCategories.find((item) => item.value === value)?.label || "Other";
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonth(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return "—";
  const [year, month] = value.split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleString(undefined, { month: "long", year: "numeric" });
}

const emptyForm = { title: "", classId: "", studentId: "", category: "TUITION" as FeeCategory, billingMonth: currentMonth(), amount: "", dueDate: "", description: "" };
const emptyPayment = { amount: "", method: "CASH", reference: "", note: "" };

const moneyFormatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function formatMoney(value: number | string | null | undefined) {
  const number = Number(value);
  return moneyFormatter.format(Number.isFinite(number) ? number : 0);
}

function StatusBadge({ status }: { status: FeeStatus }) {
  const styles: Record<FeeStatus, string> = {
    UNPAID: "bg-amber-50 text-amber-700",
    PARTIAL: "bg-sky-50 text-sky-700",
    PAID: "bg-emerald-50 text-emerald-700",
  };
  const labels: Record<FeeStatus, string> = { UNPAID: "Unpaid", PARTIAL: "Partial", PAID: "Paid" };
  return <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}>{labels[status]}</span>;
}

function SummaryCard({ label, value, tone }: { label: string; value: string; tone?: "muted" | "positive" | "warning" }) {
  const valueClass = tone === "positive" ? "text-emerald-700" : tone === "warning" ? "text-amber-700" : "text-zinc-950";
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white px-5 py-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${valueClass}`}>{value}</p>
    </div>
  );
}

export default function FeesPage() {
  const { user } = useAuth();
  const canManage = user?.role === "ADMIN" || user?.role === "SCHOOL_ADMIN";
  const isStaff = canManage || user?.role === "TEACHER";

  const [items, setItems] = useState<FeeItem[]>([]);
  const [summary, setSummary] = useState<FeeSummary | null>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [filterClassId, setFilterClassId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterMonth, setFilterMonth] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [assignMode, setAssignMode] = useState<"class" | "student">("student");
  const [studentOptions, setStudentOptions] = useState<StudentItem[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<FeeItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [paymentForm, setPaymentForm] = useState(emptyPayment);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [confirmDeleteFee, setConfirmDeleteFee] = useState<FeeItem | null>(null);
  const [confirmDeletePayment, setConfirmDeletePayment] = useState<{ feeId: string; paymentId: string } | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setQ(search.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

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

  useEffect(() => {
    const timer = setTimeout(() => { void loadClasses(); }, 0);
    return () => clearTimeout(timer);
  }, [loadClasses]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "10" });
      if (q) qs.set("search", q);
      if (filterClassId && isStaff) qs.set("classId", filterClassId);
      if (filterStatus) qs.set("status", filterStatus);
      if (filterCategory) qs.set("category", filterCategory);
      if (filterMonth) qs.set("billingMonth", filterMonth);
      const res = await api<FeesResponse>(`/api/fees?${qs.toString()}`);
      setItems(res.fees || []);
      setSummary(res.summary || null);
      setTotal(res.meta?.total ?? (res.fees || []).length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load fees.");
      setItems([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [user, page, q, filterClassId, filterStatus, filterCategory, filterMonth, isStaff]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!showForm || assignMode !== "student" || !form.classId) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setStudentOptions([]);
      setStudentsLoading(true);
      api<{ students: StudentItem[] }>(`/api/students/class/${form.classId}?page=1&limit=100`)
        .then((res) => { if (!cancelled) setStudentOptions(res.students || []); })
        .catch(() => { if (!cancelled) setStudentOptions([]); })
        .finally(() => { if (!cancelled) setStudentsLoading(false); });
    }, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [showForm, assignMode, form.classId]);

  function openCreate() {
    setAssignMode("student");
    setForm({ ...emptyForm, classId: filterClassId || classes[0]?.id || "" });
    setFormError(null);
    setNotice(null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setForm(emptyForm);
    setAssignMode("student");
    setStudentOptions([]);
    setFormError(null);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (!form.classId) throw new Error("Please select a class.");
      if (assignMode === "student" && !form.studentId) throw new Error("Please select a student.");
      const amount = Number(form.amount);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter an amount greater than zero.");
      const res = await api<{ created: number; totalAmount: number }>("/api/fees", {
        method: "POST",
        body: JSON.stringify({
          title: form.title.trim(),
          classId: assignMode === "student" ? undefined : form.classId,
          studentId: assignMode === "student" ? form.studentId : undefined,
          category: form.category,
          billingMonth: form.billingMonth || null,
          amount,
          dueDate: form.dueDate || null,
          description: form.description.trim() || null,
        }),
      });
      setShowForm(false);
      setForm(emptyForm);
      setAssignMode("class");
      setStudentOptions([]);
      setNotice(
        res.created > 0
          ? assignMode === "student"
            ? `Fee assigned to the student (${formatMoney(res.totalAmount)}).`
            : `Fee assigned to ${res.created} student${res.created === 1 ? "" : "s"} (${formatMoney(res.totalAmount)} total).`
          : "No students were found in that class."
      );
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to create fee.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleDetails(fee: FeeItem) {
    if (expandedId === fee.id) {
      setExpandedId(null);
      setDetail(null);
      return;
    }
    setExpandedId(fee.id);
    setDetail(null);
    setDetailError(null);
    setPaymentError(null);
    setPaymentForm(emptyPayment);
    setDetailLoading(true);
    try {
      const data = await api<FeeItem>(`/api/fees/${fee.id}`);
      setDetail(data);
      setPaymentForm({ ...emptyPayment, amount: data.balance > 0 ? String(data.balance) : "" });
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : "Failed to load fee details.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function onRecordPayment(feeId: string) {
    setPaymentSaving(true);
    setPaymentError(null);
    try {
      const amount = Number(paymentForm.amount);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a payment amount greater than zero.");
      const updated = await api<FeeItem>(`/api/fees/${feeId}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount,
          method: paymentForm.method,
          reference: paymentForm.reference.trim() || null,
          note: paymentForm.note.trim() || null,
        }),
      });
      setDetail(updated);
      setPaymentForm({ ...emptyPayment, amount: updated.balance > 0 ? String(updated.balance) : "" });
      setNotice("Payment recorded.");
      await load();
    } catch (e) {
      setPaymentError(e instanceof Error ? e.message : "Failed to record payment.");
    } finally {
      setPaymentSaving(false);
    }
  }

  async function onDeletePayment() {
    if (!confirmDeletePayment) return;
    const { feeId, paymentId } = confirmDeletePayment;
    setPaymentError(null);
    try {
      const updated = await api<FeeItem>(`/api/fees/${feeId}/payments/${paymentId}`, { method: "DELETE" });
      setDetail(updated);
      setPaymentForm({ ...emptyPayment, amount: updated.balance > 0 ? String(updated.balance) : "" });
      setConfirmDeletePayment(null);
      await load();
    } catch (e) {
      setPaymentError(e instanceof Error ? e.message : "Failed to delete payment.");
    }
  }

  async function onDeleteFee() {
    if (!confirmDeleteFee) return;
    try {
      await api(`/api/fees/${confirmDeleteFee.id}`, { method: "DELETE" });
      if (expandedId === confirmDeleteFee.id) {
        setExpandedId(null);
        setDetail(null);
      }
      setConfirmDeleteFee(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete fee.");
    }
  }

  async function openReport() {
    setReportOpen(true);
    setReceipt(null);
    setReportLoading(true);
    setReportError(null);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set("search", q);
      if (filterClassId && isStaff) qs.set("classId", filterClassId);
      if (filterCategory) qs.set("category", filterCategory);
      if (filterMonth) qs.set("billingMonth", filterMonth);
      const res = await api<ReportResponse>(`/api/fees/report/pending?${qs.toString()}`);
      setReport(res);
    } catch (e) {
      setReport(null);
      setReportError(e instanceof Error ? e.message : "Failed to load the pending-fees report.");
    } finally {
      setReportLoading(false);
    }
  }

  function closeReport() {
    setReportOpen(false);
    setReport(null);
    setReportError(null);
  }

  function openReceipt(fee: FeeItem, payment: FeePayment) {
    setReportOpen(false);
    setReport(null);
    setReceipt({ fee, payment });
  }

  function closeReceipt() {
    setReceipt(null);
  }

  function downloadReportCsv() {
    if (!report) return;
    const escape = (value: unknown) => {
      const text = value === null || value === undefined ? "" : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const header = ["Student", "Username", "Email", "Class", "Months", "Fees", "Total billed", "Paid", "Pending"];
    const lines = report.rows.map((row) => [
      row.student.name,
      row.student.username || "",
      row.student.email || "",
      row.class?.name || "",
      row.months.join(" "),
      row.feeCount,
      row.totalAmount.toFixed(2),
      row.paidAmount.toFixed(2),
      row.pending.toFixed(2),
    ]);
    const csv = [header, ...lines].map((line) => line.map(escape).join(",")).join("\r\n");
    const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const monthPart = filterMonth || "all-months";
    link.href = url;
    link.download = `pending-fees-${monthPart}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const reportFilterText = [
    filterMonth ? formatMonth(filterMonth) : "All months",
    filterCategory ? `${categoryLabel(filterCategory as FeeCategory)} fees` : "All fee types",
    filterClassId ? classes.find((c) => c.id === filterClassId)?.name || "Selected class" : "All classes",
  ].join(" · ");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fees"
        description={
          canManage
            ? "Assign fees to students, track payments, and manage outstanding balances."
            : isStaff
              ? "View fees and payment status for your school."
              : "Your fees and payment history."
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search fee or student"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 sm:w-56"
            />
            {isStaff ? (
              <select
                value={filterClassId}
                onChange={(e) => { setPage(1); setFilterClassId(e.target.value); }}
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">All classes</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : null}
            <select
              value={filterStatus}
              onChange={(e) => { setPage(1); setFilterStatus(e.target.value); }}
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIAL">Partial</option>
              <option value="PAID">Paid</option>
            </select>
            <select
              value={filterCategory}
              onChange={(e) => { setPage(1); setFilterCategory(e.target.value); }}
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All categories</option>
              {feeCategories.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => { setPage(1); setFilterMonth(e.target.value); }}
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
              aria-label="Filter by month"
            />
            {isStaff ? (
              <button
                onClick={() => void openReport()}
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Pending report
              </button>
            ) : null}
            {canManage ? (
              <button
                onClick={() => { if (showForm) closeForm(); else openCreate(); }}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
              >
                {showForm ? "Close" : "Add fee"}
              </button>
            ) : null}
          </div>
        }
      />

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div> : null}

      {summary ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard label="Total billed" value={formatMoney(summary.totalAmount)} />
            <SummaryCard label="Collected" value={formatMoney(summary.paidAmount)} tone="positive" />
            <SummaryCard
              label="Pending fees"
              value={formatMoney(summary.pending ?? summary.balance)}
              tone={(summary.pending ?? summary.balance) > 0 ? "warning" : "positive"}
            />
          </div>
          {summary.byCategory ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {feeCategories.map(({ value, label }) => {
                const totals = summary.byCategory?.[value];
                return (
                  <div key={value} className="rounded-2xl border border-zinc-200 bg-white px-5 py-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${categoryStyles[value]}`}>{label}</span>
                      <span className="text-xs text-zinc-500">{formatMoney(totals?.totalAmount)}</span>
                    </div>
                    <p className="mt-2 text-sm text-zinc-600">
                      Paid {formatMoney(totals?.paidAmount)} · Pending{" "}
                      <span className={(totals?.balance || 0) > 0 ? "font-medium text-amber-700" : "font-medium text-emerald-700"}>
                        {formatMoney(totals?.balance)}
                      </span>
                    </p>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {showForm && canManage ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-zinc-950">Add fee</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Assign a fee to every student in a class, or to a single student. Students are notified when a fee is assigned.
          </p>
          {formError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div> : null}
          <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium text-zinc-800">Title *</span>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Term 1 tuition" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium text-zinc-800">Assign to *</span>
              <div className="inline-flex rounded-xl border border-zinc-300 bg-zinc-50 p-1">
                <button
                  type="button"
                  onClick={() => { setAssignMode("class"); setForm({ ...form, studentId: "" }); setStudentOptions([]); }}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${assignMode === "class" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
                >
                  Whole class
                </button>
                <button
                  type="button"
                  onClick={() => setAssignMode("student")}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${assignMode === "student" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
                >
                  Single student
                </button>
              </div>
            </div>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Class *</span>
              <select required value={form.classId} onChange={(e) => { setForm({ ...form, classId: e.target.value, studentId: "" }); setStudentOptions([]); }} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                <option value="">Select a class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            {assignMode === "student" ? (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-zinc-800">Student *</span>
                <select
                  required
                  value={form.studentId}
                  onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                  disabled={!form.classId || studentsLoading}
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900 disabled:bg-zinc-50"
                >
                  <option value="">{!form.classId ? "Select a class first" : studentsLoading ? "Loading students..." : studentOptions.length === 0 ? "No students in this class" : "Select a student"}</option>
                  {studentOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}{s.user?.username ? ` (${s.user.username})` : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-zinc-800">Amount per student *</span>
                <input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
              </label>
            )}
            {assignMode === "student" ? (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-zinc-800">Amount *</span>
                <input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
              </label>
            ) : null}
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Fee type *</span>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as FeeCategory })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900">
                {feeCategories.map((item) => (
                  <option key={item.value} value={item.value}>{item.label} fees</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Billing month *</span>
              <input required type="month" value={form.billingMonth} onChange={(e) => setForm({ ...form, billingMonth: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium text-zinc-800">Due date (optional)</span>
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium text-zinc-800">Description (optional)</span>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" />
            </label>
            <div className="flex items-center gap-3 sm:col-span-2">
              <button type="submit" disabled={saving} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">
                {saving ? "Saving..." : assignMode === "student" ? "Assign fee" : "Create fee"}
              </button>
              <button type="button" onClick={closeForm} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-100 px-5 py-3 text-sm text-zinc-600">{total} total</div>
        <div className="divide-y divide-zinc-100">
          {loading ? (
            <div className="px-5 py-8 text-sm text-zinc-500">Loading fees...</div>
          ) : items.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-zinc-900">No fees found</p>
              <p className="mt-1 text-sm text-zinc-600">
                {canManage ? "Create a fee for a student to get started." : isStaff ? "No fees have been assigned yet." : "You have no fees assigned."}
              </p>
            </div>
          ) : (
            items.map((fee) => {
              const expanded = expandedId === fee.id;
              const current = detail && detail.id === fee.id ? detail : fee;
              const payments = current.payments || [];
              return (
                <div key={fee.id} className="px-5 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-zinc-950">{fee.title}</p>
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${categoryStyles[fee.category] || categoryStyles.OTHER}`}>
                          {categoryLabel(fee.category)}
                        </span>
                        <StatusBadge status={fee.status} />
                        {fee.class?.name ? <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700">{fee.class.name}</span> : null}
                      </div>
                      <p className="mt-1 text-sm text-zinc-600">
                        {fee.student?.name || "Student"}
                        {fee.student?.user?.username ? <span className="text-zinc-400"> · {fee.student.user.username}</span> : null}
                      </p>
                      {fee.description ? <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-600">{fee.description}</p> : null}
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                        <span>Month: {formatMonth(fee.billingMonth)}</span>
                        <span>Due: {formatDate(fee.dueDate)}</span>
                        <span>Created: {formatDate(fee.createdAt)}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-left sm:text-right">
                      <p className="text-sm font-semibold text-zinc-950">{formatMoney(fee.amount)}</p>
                      <p className="text-xs text-zinc-500">
                        Paid {formatMoney(fee.paidAmount)} · Balance{" "}
                        <span className={fee.balance > 0 ? "font-medium text-amber-700" : "font-medium text-emerald-700"}>{formatMoney(fee.balance)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button onClick={() => void toggleDetails(fee)} className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                      {expanded ? "Hide details" : "Details & payments"}
                    </button>
                    {canManage ? (
                      <button onClick={() => setConfirmDeleteFee(fee)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Delete</button>
                    ) : null}
                  </div>

                  {expanded ? (
                    <div className="mt-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
                      {detailError ? <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{detailError}</div> : null}
                      {detailLoading && !detail ? <p className="text-sm text-zinc-500">Loading payments...</p> : null}
                      {detail && detail.id === fee.id ? (
                        <div className="space-y-4">
                          <div>
                            <h3 className="text-sm font-semibold text-zinc-900">Payment history</h3>
                            {payments.length === 0 ? (
                              <p className="mt-1 text-sm text-zinc-500">No payments recorded yet.</p>
                            ) : (
                              <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
                                {payments.map((payment) => (
                                  <li key={payment.id} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0 text-sm text-zinc-700">
                                      <span className="font-medium text-zinc-900">{formatMoney(payment.amount)}</span>
                                      <span className="text-zinc-500"> · {payment.method.replace(/_/g, " ")}</span>
                                      {payment.reference ? <span className="text-zinc-500"> · Ref {payment.reference}</span> : null}
                                      <p className="text-xs text-zinc-500">
                                        {formatDate(payment.paidAt)}
                                        {payment.recordedByUser?.username ? ` · by ${payment.recordedByUser.username}` : ""}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-3 self-start sm:self-auto">
                                      <button onClick={() => openReceipt(current, payment)} className="text-xs font-medium text-zinc-700 hover:text-zinc-900">Receipt</button>
                                      {canManage ? (
                                        <button onClick={() => setConfirmDeletePayment({ feeId: fee.id, paymentId: payment.id })} className="text-xs font-medium text-red-600 hover:text-red-700">Remove</button>
                                      ) : null}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          {canManage ? (
                            current.balance > 0 ? (
                              <form
                                onSubmit={(e) => { e.preventDefault(); void onRecordPayment(fee.id); }}
                                className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-3 sm:grid-cols-2"
                              >
                                <p className="text-sm font-semibold text-zinc-900 sm:col-span-2">Record payment</p>
                                {paymentError ? <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{paymentError}</div> : null}
                                <label className="block text-sm">
                                  <span className="mb-1 block text-xs font-medium text-zinc-600">Amount *</span>
                                  <input required type="number" min="0.01" step="0.01" max={current.balance} value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900" />
                                </label>
                                <label className="block text-sm">
                                  <span className="mb-1 block text-xs font-medium text-zinc-600">Method</span>
                                  <select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm">
                                    <option value="CASH">Cash</option>
                                    <option value="BANK_TRANSFER">Bank transfer</option>
                                    <option value="CARD">Card</option>
                                    <option value="ONLINE">Online</option>
                                    <option value="OTHER">Other</option>
                                  </select>
                                </label>
                                <label className="block text-sm">
                                  <span className="mb-1 block text-xs font-medium text-zinc-600">Reference (optional)</span>
                                  <input value={paymentForm.reference} onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900" />
                                </label>
                                <label className="block text-sm">
                                  <span className="mb-1 block text-xs font-medium text-zinc-600">Note (optional)</span>
                                  <input value={paymentForm.note} onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900" />
                                </label>
                                <div className="sm:col-span-2">
                                  <button type="submit" disabled={paymentSaving} className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">
                                    {paymentSaving ? "Saving..." : "Add payment"}
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">This fee is fully paid.</p>
                            )
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>

      {reportOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div id="print-report" className="mt-10 w-full max-w-4xl rounded-2xl bg-white shadow-xl print:mt-0 print:max-w-none print:shadow-none">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 p-5 print:hidden">
              <div>
                <h2 className="text-lg font-semibold text-zinc-950">Pending fees report</h2>
                <p className="mt-1 text-sm text-zinc-600">{reportFilterText}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={downloadReportCsv} disabled={!report} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50">
                  Export CSV
                </button>
                <button onClick={() => window.print()} disabled={!report} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50">
                  Print / PDF
                </button>
                <button onClick={closeReport} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800">
                  Close
                </button>
              </div>
            </div>

            <div className="p-5">
              {reportError ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{reportError}</div> : null}
              {reportLoading ? <p className="text-sm text-zinc-500">Loading report...</p> : null}
              {report && !reportLoading ? (
                <div className="space-y-4">
                  <div className="hidden print:block">
                    <h1 className="text-xl font-semibold text-zinc-950">Pending fees report</h1>
                    <p className="text-sm text-zinc-600">{reportFilterText}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-zinc-200 px-4 py-3">
                      <p className="text-xs uppercase tracking-wide text-zinc-500">Students</p>
                      <p className="mt-1 text-lg font-semibold text-zinc-950">{report.summary.students}</p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 px-4 py-3">
                      <p className="text-xs uppercase tracking-wide text-zinc-500">Pending fees</p>
                      <p className="mt-1 text-lg font-semibold text-zinc-950">{report.summary.pendingFees}</p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 px-4 py-3">
                      <p className="text-xs uppercase tracking-wide text-zinc-500">Total billed</p>
                      <p className="mt-1 text-lg font-semibold text-zinc-950">{formatMoney(report.summary.totalAmount)}</p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 px-4 py-3">
                      <p className="text-xs uppercase tracking-wide text-zinc-500">Pending amount</p>
                      <p className={`mt-1 text-lg font-semibold ${report.summary.pending > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                        {formatMoney(report.summary.pending)}
                      </p>
                    </div>
                  </div>

                  {report.rows.length === 0 ? (
                    <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                      No pending fees for the selected filters.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-zinc-200">
                      <table className="w-full min-w-[640px] text-sm">
                        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                          <tr>
                            <th className="px-4 py-2 font-medium">Student</th>
                            <th className="px-4 py-2 font-medium">Class</th>
                            <th className="px-4 py-2 font-medium">Months</th>
                            <th className="px-4 py-2 text-right font-medium">Fees</th>
                            <th className="px-4 py-2 text-right font-medium">Billed</th>
                            <th className="px-4 py-2 text-right font-medium">Paid</th>
                            <th className="px-4 py-2 text-right font-medium">Pending</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {report.rows.map((row) => (
                            <tr key={row.student.id}>
                              <td className="px-4 py-2">
                                <p className="font-medium text-zinc-900">{row.student.name}</p>
                                {row.student.username ? <p className="text-xs text-zinc-500">{row.student.username}</p> : null}
                              </td>
                              <td className="px-4 py-2 text-zinc-600">{row.class?.name || "—"}</td>
                              <td className="px-4 py-2 text-zinc-600">{row.months.length ? row.months.map((m) => formatMonth(m)).join(", ") : "—"}</td>
                              <td className="px-4 py-2 text-right text-zinc-600">{row.feeCount}</td>
                              <td className="px-4 py-2 text-right text-zinc-700">{formatMoney(row.totalAmount)}</td>
                              <td className="px-4 py-2 text-right text-zinc-700">{formatMoney(row.paidAmount)}</td>
                              <td className="px-4 py-2 text-right font-medium text-amber-700">{formatMoney(row.pending)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="border-t border-zinc-200 bg-zinc-50">
                          <tr>
                            <td className="px-4 py-2 font-medium text-zinc-700" colSpan={4}>Total</td>
                            <td className="px-4 py-2 text-right font-medium text-zinc-900">{formatMoney(report.summary.totalAmount)}</td>
                            <td className="px-4 py-2 text-right font-medium text-zinc-900">{formatMoney(report.summary.paidAmount)}</td>
                            <td className="px-4 py-2 text-right font-semibold text-amber-700">{formatMoney(report.summary.pending)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {receipt ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div id="print-receipt" className="mt-10 w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl print:mt-0 print:max-w-none print:shadow-none">
            <div className="flex justify-end gap-2 print:hidden">
              <button onClick={() => window.print()} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                Print / Save PDF
              </button>
              <button onClick={closeReceipt} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800">
                Close
              </button>
            </div>

            <div className="border-b border-zinc-200 pb-4 text-center">
              <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Payment receipt</p>
              <h2 className="mt-1 text-lg font-semibold text-zinc-950">{receipt.fee.school?.name || "School"}</h2>
              <p className="mt-1 text-xs text-zinc-500">Receipt #{receipt.payment.id.slice(-8).toUpperCase()}</p>
            </div>

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Date</dt>
                <dd className="text-right font-medium text-zinc-900">{formatDate(receipt.payment.paidAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Student</dt>
                <dd className="text-right font-medium text-zinc-900">
                  {receipt.fee.student?.name || "Student"}
                  {receipt.fee.student?.user?.username ? <span className="block text-xs font-normal text-zinc-500">{receipt.fee.student.user.username}</span> : null}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Class</dt>
                <dd className="text-right text-zinc-900">{receipt.fee.class?.name || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Fee</dt>
                <dd className="text-right text-zinc-900">
                  {receipt.fee.title}
                  <span className="block text-xs text-zinc-500">{categoryLabel(receipt.fee.category)} · {formatMonth(receipt.fee.billingMonth)}</span>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Method</dt>
                <dd className="text-right text-zinc-900">{receipt.payment.method.replace(/_/g, " ")}</dd>
              </div>
              {receipt.payment.reference ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">Reference</dt>
                  <dd className="text-right text-zinc-900">{receipt.payment.reference}</dd>
                </div>
              ) : null}
              {receipt.payment.note ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-zinc-500">Note</dt>
                  <dd className="text-right text-zinc-900">{receipt.payment.note}</dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-4 rounded-xl bg-zinc-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-600">Amount paid</span>
                <span className="text-base font-semibold text-zinc-950">{formatMoney(receipt.payment.amount)}</span>
              </div>
              <div className="mt-2 flex justify-between text-xs text-zinc-500">
                <span>Fee total</span>
                <span>{formatMoney(receipt.fee.amount)}</span>
              </div>
              <div className="mt-1 flex justify-between text-xs text-zinc-500">
                <span>Paid to date</span>
                <span>{formatMoney(receipt.fee.paidAmount)}</span>
              </div>
              <div className="mt-1 flex justify-between text-xs text-zinc-500">
                <span>Balance</span>
                <span className={receipt.fee.balance > 0 ? "font-medium text-amber-700" : "font-medium text-emerald-700"}>{formatMoney(receipt.fee.balance)}</span>
              </div>
            </div>

            <div className="mt-4 flex justify-between text-xs text-zinc-500">
              <span>{receipt.payment.recordedByUser?.username ? `Received by ${receipt.payment.recordedByUser.username}` : "Received"}</span>
              <span>Generated {formatDate(new Date().toISOString())}</span>
            </div>
            <p className="mt-4 text-center text-xs text-zinc-400">Thank you for your payment.</p>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={!!confirmDeleteFee}
        title="Delete fee"
        message={confirmDeleteFee ? `Delete "${confirmDeleteFee.title}"${confirmDeleteFee.student?.name ? ` for ${confirmDeleteFee.student.name}` : ""}? This will also remove its payment history.` : ""}
        confirmLabel="Delete"
        tone="danger"
        onCancel={() => setConfirmDeleteFee(null)}
        onConfirm={() => void onDeleteFee()}
      />
      <ConfirmDialog
        open={!!confirmDeletePayment}
        title="Remove payment"
        message="Remove this payment record? The fee balance will be recalculated."
        confirmLabel="Remove payment"
        tone="danger"
        onCancel={() => setConfirmDeletePayment(null)}
        onConfirm={() => void onDeletePayment()}
      />
    </div>
  );
}
