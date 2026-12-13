"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { api } from "@/lib/api";


type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
type ClassItem = { id: string; name: string; schoolId?: string };
type StudentItem = { id: string; name?: string; user?: { username?: string; email?: string } };
type AttendanceRecord = {
  id: string;
  date: string;
  status: AttendanceStatus;
  note?: string | null;
  studentId: string;
  classId: string;
  student?: { name?: string; user?: { username?: string; email?: string } };
  class?: { name?: string };
};

type AttendanceListResponse = {
  attendance: AttendanceRecord[];
  meta?: { total?: number; page?: number; totalPages?: number; limit?: number };
};

type AttendanceCounts = {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendanceRate: number;
};

type AnalyticsStudentRow = AttendanceCounts & {
  student: { id: string; name?: string; username?: string | null; email?: string | null };
  class?: { id: string; name: string } | null;
  months: string[];
};

type AnalyticsResponse = {
  filters: { schoolId?: string | null; classId?: string | null; studentId?: string | null; from?: string | null; to?: string | null };
  summary: AttendanceCounts;
  byMonth: (AttendanceCounts & { month: string })[];
  students: AnalyticsStudentRow[];
  totalStudents: number;
};

const STATUSES: AttendanceStatus[] = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];

function formatDateOnly(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString();
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfMonthIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function formatMonthLabel(value: string) {
  if (!/^\d{4}-\d{2}$/.test(value)) return value;
  const [year, month] = value.split("-");
  return new Date(Number(year), Number(month) - 1, 1).toLocaleString(undefined, { month: "short", year: "numeric" });
}

function statusBadge(status: AttendanceStatus) {
  const base = "inline-flex rounded-full px-2 py-0.5 text-xs font-medium";
  if (status === "PRESENT") return `${base} bg-emerald-50 text-emerald-700`;
  if (status === "ABSENT") return `${base} bg-red-50 text-red-700`;
  if (status === "LATE") return `${base} bg-amber-50 text-amber-700`;
  return `${base} bg-zinc-100 text-zinc-700`;
}

export default function AttendancePage() {
  const { user } = useAuth();
  const isStaff = user?.role === "ADMIN" || user?.role === "SCHOOL_ADMIN" || user?.role === "TEACHER";

  // staff mark flow
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [date, setDate] = useState(todayIso());
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [marks, setMarks] = useState<Record<string, { status: AttendanceStatus; note: string }>>({});
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // records list
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filterDate, setFilterDate] = useState("");
  const [filterStatus, setFilterStatus] = useState<"" | AttendanceStatus>("");
  const [filterClassId, setFilterClassId] = useState("");

  const selectedClass = useMemo(() => classes.find((c) => c.id === selectedClassId) || null, [classes, selectedClassId]);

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

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      const t = setTimeout(() => setSelectedClassId(classes[0].id), 0);
      return () => clearTimeout(t);
    }
  }, [classes, selectedClassId]);

  function normalizeDateInput(value: string) {
    const v = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    const m = v.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    const m2 = v.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
    if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}`;
    return v;
  }

  const loadRoster = useCallback(async () => {
    if (!user || !isStaff || !selectedClassId) { setStudents([]); setMarks({}); return; }
    setLoadingRoster(true);
    setSaveError(null);
    setSaveMsg(null);
    try {
      const res = await api<{ students: StudentItem[] }>(`/api/students/class/${selectedClassId}?page=1&limit=100`);
      const list = res.students || [];
      setStudents(list);

      // prefill from existing attendance for date
      const normalizedDate = normalizeDateInput(date);
      const existing: Record<string, { status: AttendanceStatus; note: string }> = {};
      if (/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
        try {
          const existingRes = await api<{ records: AttendanceRecord[] }>(`/api/attendance/class/${selectedClassId}?date=${encodeURIComponent(normalizedDate)}`);
          for (const r of (existingRes.records || [])) {
            existing[r.studentId] = { status: r.status, note: r.note || "" };
          }
        } catch {
          // no existing or not accessible; ignore
        }
      }

      const next: Record<string, { status: AttendanceStatus; note: string }> = {};
      for (const s of list) {
        next[s.id] = existing[s.id] || { status: "PRESENT", note: "" };
      }
      setMarks(next);
    } catch (e) {
      setStudents([]);
      setMarks({});
      setSaveError(e instanceof Error ? e.message : "Failed to load class students.");
    } finally {
      setLoadingRoster(false);
    }
  }, [user, isStaff, selectedClassId, date]);

  useEffect(() => { const t = setTimeout(() => { void loadRoster(); }, 0); return () => clearTimeout(t); }, [loadRoster]);

  const loadRecords = useCallback(async () => {
    if (!user) return;
    setLoadingRecords(true);
    setRecordsError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "10" });
      if (filterDate) qs.set("date", filterDate);
      if (filterStatus) qs.set("status", filterStatus);
      if (filterClassId) qs.set("classId", filterClassId);
      // students are auto-scoped by backend
      const res = await api<AttendanceListResponse>(`/api/attendance?${qs.toString()}`);
      setRecords(res.attendance || []);
      setTotal(res.meta?.total ?? (res.attendance || []).length);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch (e) {
      setRecordsError(e instanceof Error ? e.message : "Failed to load attendance.");
      setRecords([]);
    } finally {
      setLoadingRecords(false);
    }
  }, [user, page, filterDate, filterStatus, filterClassId]);

  useEffect(() => { const t = setTimeout(() => { void loadRecords(); }, 0); return () => clearTimeout(t); }, [loadRecords]);

  async function onSaveAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClassId || students.length === 0) return;
    const normalizedDate = normalizeDateInput(date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
      setSaveError("Please select a valid date.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveMsg(null);
    try {
      const payload = {
        classId: selectedClassId,
        date: normalizedDate,
        records: students.map((s) => ({
          studentId: s.id,
          status: marks[s.id]?.status || "PRESENT",
          note: marks[s.id]?.note?.trim() || undefined,
        })),
      };
      const res = await api<{ message?: string; count?: number }>("/api/attendance/mark", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (normalizedDate !== date) setDate(normalizedDate);
      setSaveMsg(res.message || `Attendance saved for ${students.length} students.`);
      await loadRecords();
      await loadRoster();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Failed to save attendance.");
    } finally {
      setSaving(false);
    }
  }

  function setAll(status: AttendanceStatus) {
    setMarks((prev) => {
      const next = { ...prev };
      for (const s of students) next[s.id] = { status, note: next[s.id]?.note || "" };
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        description={isStaff ? "Mark class attendance and review records." : "View your attendance records."}
      />

      {isStaff ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-950">Mark attendance</h2>
              <p className="mt-1 text-sm text-zinc-600">Choose a class and date, then save attendance for the students.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {STATUSES.map((s) => (
                <button key={s} type="button" onClick={() => setAll(s)} className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                  Mark all {s.toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {saveError ? <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</div> : null}
          {saveMsg ? <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{saveMsg}</div> : null}

          <form onSubmit={onSaveAttendance} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-zinc-800">Class</span>
                <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" disabled={classes.length === 0}>
                  {classes.length === 0 ? <option value="">No classes available</option> : null}
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-zinc-800">Date</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 outline-none focus:border-zinc-900" required />
              </label>
            </div>

            <div className="overflow-hidden rounded-xl border border-zinc-200">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-zinc-50 text-zinc-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">Student</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {loadingRoster ? (
                      <tr><td className="px-4 py-6 text-zinc-500" colSpan={3}>Loading students...</td></tr>
                    ) : !selectedClassId ? (
                      <tr><td className="px-4 py-6 text-zinc-500" colSpan={3}>Select a class to mark attendance.</td></tr>
                    ) : students.length === 0 ? (
                      <tr><td className="px-4 py-6 text-zinc-500" colSpan={3}>No students found in this class.</td></tr>
                    ) : students.map((s) => (
                      <tr key={s.id} className="text-zinc-700">
                        <td className="px-4 py-3">
                          <div className="font-medium text-zinc-900">{s.name || s.user?.username || "Student"}</div>
                          <div className="text-xs text-zinc-500">{s.user?.email || ""}</div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={marks[s.id]?.status || "PRESENT"}
                            onChange={(e) => setMarks((prev) => ({ ...prev, [s.id]: { status: e.target.value as AttendanceStatus, note: prev[s.id]?.note || "" } }))}
                            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-zinc-900"
                          >
                            {STATUSES.map((st) => <option key={st} value={st}>{st.charAt(0) + st.slice(1).toLowerCase()}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            value={marks[s.id]?.note || ""}
                            onChange={(e) => setMarks((prev) => ({ ...prev, [s.id]: { status: prev[s.id]?.status || "PRESENT", note: e.target.value } }))}
                            placeholder="Optional note"
                            className="w-full min-w-[180px] rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button type="submit" disabled={saving || !selectedClassId || students.length === 0} className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60">
                {saving ? "Saving..." : "Save attendance"}
              </button>
              <p className="text-xs text-zinc-500">{selectedClass ? `Class: ${selectedClass.name}` : "Select a class"}</p>
            </div>
          </form>
        </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-950">Attendance records</h2>
            <p className="mt-1 text-sm text-zinc-600">{isStaff ? "Review attendance records for your scope." : "Your attendance history."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isStaff ? (
              <select value={filterClassId} onChange={(e) => { setPage(1); setFilterClassId(e.target.value); }} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm">
                <option value="">All classes</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : null}
            <input type="date" value={filterDate} onChange={(e) => { setPage(1); setFilterDate(e.target.value); }} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm" />
            <select value={filterStatus} onChange={(e) => { setPage(1); setFilterStatus(e.target.value as "" | AttendanceStatus); }} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm">
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
            </select>
            {(filterDate || filterStatus || filterClassId) ? (
              <button onClick={() => { setPage(1); setFilterDate(""); setFilterStatus(""); setFilterClassId(""); }} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50">Clear</button>
            ) : null}
          </div>
        </div>

        {recordsError ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{recordsError}</div> : null}

        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  {isStaff ? <th className="px-4 py-3 font-medium">Student</th> : null}
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {loadingRecords ? (
                  <tr><td className="px-4 py-6 text-zinc-500" colSpan={isStaff ? 5 : 4}>Loading attendance...</td></tr>
                ) : records.length === 0 ? (
                  <tr><td className="px-4 py-6 text-zinc-500" colSpan={isStaff ? 5 : 4}>No attendance records found.</td></tr>
                ) : records.map((r) => (
                  <tr key={r.id} className="text-zinc-700">
                    <td className="px-4 py-3 text-zinc-900">{formatDateOnly(r.date)}</td>
                    {isStaff ? <td className="px-4 py-3">{r.student?.name || r.student?.user?.username || "—"}</td> : null}
                    <td className="px-4 py-3">{r.class?.name || "—"}</td>
                    <td className="px-4 py-3"><span className={statusBadge(r.status)}>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</span></td>
                    <td className="px-4 py-3 text-zinc-600">{r.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
      </section>
    </div>
  );
}
