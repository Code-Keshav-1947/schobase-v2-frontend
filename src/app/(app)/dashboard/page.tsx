"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, type AuthUser } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { roleLabel } from "@/lib/nav";
import { useAuth } from "@/components/auth-provider";

type HealthState = "checking" | "ok" | "down";

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
};

type NotificationsResponse = {
  notifications: NotificationItem[];
  meta?: { total?: number; unreadCount?: number };
};

type Meta = { total?: number; page?: number; limit?: number; totalPages?: number };
type School = { id: string; name: string; address?: string | null; email?: string | null; phone?: string | null };
type Person = { id: string; name?: string; schoolId?: string; createdAt?: string; user?: { username?: string; email?: string } };
type ClassItem = { id: string; name: string; createdAt?: string };

type StatCard = {
  label: string;
  value: string;
  hint: string;
  href?: string;
  tone?: "default" | "good" | "warn";
};

function StatCardView({ card }: { card: StatCard }) {
  const toneClass =
    card.tone === "good"
      ? "text-emerald-700"
      : card.tone === "warn"
        ? "text-amber-700"
        : "text-zinc-950";
  const inner = (
    <>
      <p className="text-sm font-medium text-zinc-500">{card.label}</p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${toneClass}`}>{card.value}</p>
      <p className="mt-2 text-sm text-zinc-600">{card.hint}</p>
    </>
  );
  const cls = "rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm";
  if (card.href) return <Link href={card.href} className={`${cls} block transition hover:border-zinc-300 hover:shadow`}>{inner}</Link>;
  return <div className={cls}>{inner}</div>;
}

function SectionCard({ title, description, action, children }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-950">{title}</h2>
          {description ? <p className="mt-1 text-sm text-zinc-600">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthState>("checking");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [stats, setStats] = useState<StatCard[]>([]);
  const [school, setSchool] = useState<School | null>(null);
  const [recentSchools, setRecentSchools] = useState<School[]>([]);
  const [recentPeople, setRecentPeople] = useState<{ title: string; items: { id: string; primary: string; secondary: string; meta: string }[]; href: string } | null>(null);
  const [myClassName, setMyClassName] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async (currentUser: AuthUser) => {
    setLoadingData(true);
    setDataError(null);

    const healthPromise: Promise<HealthState> = api<{ status: string; healthy?: boolean }>("/health")
      .then((d) => ((d.status === "ok" || d.healthy) ? "ok" : "down"))
      .catch(() => "down");

    const notifPromise = api<NotificationsResponse>("/api/notifications?limit=5&page=1").catch(() => null);
    const unreadPromise = api<{ unreadCount: number }>("/api/notifications/unread-count").catch(() => null);

    const role = currentUser.role;
    const schoolId = currentUser.schoolId || null;

    const schoolPromise = schoolId
      ? api<School>(`/api/schools/${schoolId}`).catch(() => null)
      : Promise.resolve(null);

    const statPromises: Promise<StatCard | null>[] = [];
    let recentSchoolsPromise: Promise<School[]> = Promise.resolve([]);
    let recentPeoplePromise: Promise<{ title: string; items: { id: string; primary: string; secondary: string; meta: string }[]; href: string } | null> = Promise.resolve(null);

    if (role === "ADMIN") {
      statPromises.push(
        api<{ schools: School[]; meta?: Meta }>("/api/schools?limit=1&page=1")
          .then((r) => ({ label: "Schools", value: String(r.meta?.total ?? r.schools?.length ?? 0), hint: "Schools on the platform", href: "/schools" }))
          .catch(() => null),
      );
      statPromises.push(
        api<{ admins: Person[]; meta?: Meta }>("/api/admins?limit=1&page=1")
          .then((r) => ({ label: "Admins", value: String(r.meta?.total ?? r.admins?.length ?? 0), hint: "Platform administrators" }))
          .catch(() => null),
      );
      statPromises.push(
        api<{ teachers: Person[]; meta?: Meta }>("/api/teachers?limit=1&page=1")
          .then((r) => ({ label: "Teachers", value: String(r.meta?.total ?? r.teachers?.length ?? 0), hint: "Teachers across all schools", href: "/teachers" }))
          .catch(() => null),
      );
      statPromises.push(
        api<{ students: Person[]; meta?: Meta }>("/api/students?limit=1&page=1")
          .then((r) => ({ label: "Students", value: String(r.meta?.total ?? r.students?.length ?? 0), hint: "Students across all schools", href: "/students" }))
          .catch(() => null),
      );
      recentSchoolsPromise = api<{ schools: School[] }>("/api/schools?limit=5&page=1").then((r) => r.schools || []).catch(() => []);
      recentPeoplePromise = api<{ teachers: Person[] }>("/api/teachers?limit=5&page=1")
        .then((r) => ({
          title: "Recent teachers",
          href: "/teachers",
          items: (r.teachers || []).map((t) => ({
            id: t.id,
            primary: t.user?.username || "Teacher",
            secondary: t.user?.email || "—",
            meta: t.createdAt ? formatDate(t.createdAt) : "",
          })),
        }))
        .catch(() => null);
    } else if (role === "SCHOOL_ADMIN") {
      if (schoolId) {
        statPromises.push(
          api<{ teachers: Person[]; meta?: Meta }>(`/api/teachers?limit=1&page=1`)
            .then((r) => ({ label: "Teachers", value: String(r.meta?.total ?? r.teachers?.length ?? 0), hint: "Teachers in your school", href: "/teachers" }))
            .catch(() => null),
        );
        statPromises.push(
          api<{ students: Person[]; meta?: Meta }>(`/api/students/school/${schoolId}?limit=1&page=1`)
            .then((r) => ({ label: "Students", value: String(r.meta?.total ?? r.students?.length ?? 0), hint: "Students in your school", href: "/students" }))
            .catch(() => null),
        );
        statPromises.push(
          api<{ classes: ClassItem[]; meta?: Meta }>(`/api/classes/school/${schoolId}?limit=1&page=1`)
            .then((r) => ({ label: "Classes", value: String(r.meta?.total ?? r.classes?.length ?? 0), hint: "Classes in your school", href: "/classes" }))
            .catch(() => null),
        );
        statPromises.push(
          api<{ schoolAdmins: Person[]; meta?: Meta }>(`/api/school-admins?limit=1&page=1`)
            .then((r) => ({ label: "School admins", value: String(r.meta?.total ?? r.schoolAdmins?.length ?? 0), hint: "Admins for your school", href: "/school-admins" }))
            .catch(() => null),
        );
        recentPeoplePromise = api<{ students: Person[] }>(`/api/students/school/${schoolId}?limit=5&page=1`)
          .then((r) => ({
            title: "Recent students",
            href: "/students",
            items: (r.students || []).map((s) => ({
              id: s.id,
              primary: s.name || s.user?.username || "Student",
              secondary: s.user?.email || "—",
              meta: s.createdAt ? formatDate(s.createdAt) : "",
            })),
          }))
          .catch(() => null);
      } else {
        setDataError("Your account is missing school scope. Some dashboard data may be unavailable.");
      }
    } else if (role === "TEACHER") {
      if (schoolId) {
        statPromises.push(
          api<{ students: Person[]; meta?: Meta }>(`/api/students/school/${schoolId}?limit=1&page=1`)
            .then((r) => ({ label: "Students (school)", value: String(r.meta?.total ?? r.students?.length ?? 0), hint: "Students in your school scope", href: "/students" }))
            .catch(() => null),
        );
      }
      statPromises.push(Promise.resolve({ label: "Role", value: "Teacher", hint: "You can view and manage students in your scope", tone: "default" as const }));
      recentPeoplePromise = schoolId
        ? api<{ students: Person[] }>(`/api/students/school/${schoolId}?limit=5&page=1`)
            .then((r) => ({
              title: "Recent students",
              href: "/students",
              items: (r.students || []).map((s) => ({
                id: s.id,
                primary: s.name || s.user?.username || "Student",
                secondary: s.user?.email || "—",
                meta: s.createdAt ? formatDate(s.createdAt) : "",
              })),
            }))
            .catch(() => null)
        : Promise.resolve(null);
    } else if (role === "STUDENT") {
      statPromises.push(Promise.resolve({ label: "Account", value: "Active", hint: "Your student account is signed in", tone: "good" as const }));
      if (currentUser.classId) {
        statPromises.push(
          api<ClassItem>(`/api/classes/${currentUser.classId}`)
            .then((c) => ({ label: "Class", value: c?.name || "Assigned", hint: "Your class", tone: "default" as const }))
            .catch(() => ({ label: "Class", value: "Assigned", hint: "Your class", tone: "default" as const }))
        );
      }
    }

    const [healthRes, notifRes, unreadRes, schoolRes, recentSchoolsRes, recentPeopleRes, ...statRes] = await Promise.all([
      healthPromise,
      notifPromise,
      unreadPromise,
      schoolPromise,
      recentSchoolsPromise,
      recentPeoplePromise,
      ...statPromises,
    ]);

    setHealth(healthRes);
    setSchool(schoolRes);
    setRecentSchools(recentSchoolsRes);
    setRecentPeople(recentPeopleRes);
    const classStat = (statRes as (StatCard | null)[]).find((s) => s?.label === "Class");
    setMyClassName(classStat?.value && classStat.value !== "Assigned" ? classStat.value : null);

    if (notifRes?.notifications) setNotifications(notifRes.notifications);
    else setNotifications([]);
    const unread = typeof unreadRes?.unreadCount === "number" ? unreadRes.unreadCount : (notifRes?.meta?.unreadCount ?? 0);
    setUnreadCount(unread);

    const resolvedStats = (statRes as (StatCard | null)[]).filter(Boolean) as StatCard[];
    resolvedStats.push({
      label: "Unread notifications",
      value: String(unread),
      hint: unread > 0 ? "You have notifications to review" : "You're all caught up",
      tone: unread > 0 ? "warn" : "good",
      href: "/notifications",
    });


    setStats(resolvedStats);
    setLoadingData(false);
  }, []);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => { void load(user); }, 0);
    return () => clearTimeout(t);
  }, [user, load]);

  async function onMarkAllRead() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await api("/api/notifications/read-all", { method: "PATCH" });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      setStats((prev) => prev.map((s) => s.label === "Unread notifications" ? { ...s, value: "0", hint: "You're all caught up", tone: "good" } : s));
    } catch {
      setDataError("Could not mark notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  }

  async function onMarkOneRead(id: string) {
    try {
      await api(`/api/notifications/${id}/read`, { method: "PATCH" });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => {
        const next = Math.max(0, c - 1);
        setStats((prev) => prev.map((s) => s.label === "Unread notifications" ? { ...s, value: String(next), hint: next > 0 ? "You have notifications to review" : "You're all caught up", tone: next > 0 ? "warn" : "good" } : s));
        return next;
      });
    } catch { /* ignore */ }
  }

  const quickActions = useMemo(() => {
    const role = user?.role;
    const items: { label: string; description: string; href: string }[] = [];
    if (role === "ADMIN") {
      items.push({ label: "Manage schools", description: "View and review schools", href: "/schools" });
      items.push({ label: "Manage teachers", description: "View teacher accounts", href: "/teachers" });
      items.push({ label: "Manage students", description: "View student records", href: "/students" });
    } else if (role === "SCHOOL_ADMIN") {
      items.push({ label: "Teachers", description: "View teachers in your school", href: "/teachers" });
      items.push({ label: "Students", description: "View students in your school", href: "/students" });
      items.push({ label: "Classes", description: "View classes in your school", href: "/classes" });
    } else if (role === "TEACHER") {
      items.push({ label: "Students", description: "View students in your school scope", href: "/students" });
    }
    items.push({ label: "Notifications", description: "See all your updates", href: "/notifications" });
    return items;
  }, [user?.role]);

  const displaySchoolName = school?.name || user?.schoolName || null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-zinc-500">Overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
            Welcome back, {user?.username || "there"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            {displaySchoolName
              ? `${roleLabel(user?.role)} dashboard for ${displaySchoolName}.`
              : `Here's what's happening in your ${roleLabel(user?.role).toLowerCase()} workspace.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
              health === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : health === "down"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${health === "ok" ? "bg-emerald-500" : health === "down" ? "bg-red-500" : "bg-amber-400"}`} />
{health === "ok" ? "System online" : health === "down" ? "System offline" : "Checking system"}
          </span>
          <button onClick={() => user && void load(user)} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
            Refresh
          </button>
        </div>
      </div>

      {dataError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
          {dataError}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(loadingData && stats.length === 0
          ? [
              { label: "Loading", value: "—", hint: "Fetching your dashboard data" },
              { label: "Loading", value: "—", hint: "Fetching your dashboard data" },
              { label: "Loading", value: "—", hint: "Fetching your dashboard data" },
              { label: "Loading", value: "—", hint: "Fetching your dashboard data" },
            ]
          : stats
        ).map((card, i) => (
          <StatCardView key={`${card.label}-${i}`} card={card} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-4">
          <SectionCard
            title="Notifications"
            description="Recent updates for your account."
            action={
              <button
                onClick={onMarkAllRead}
                disabled={markingAll || unreadCount === 0}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {markingAll ? "Marking..." : "Mark all read"}
              </button>
            }
          >
            <div className="space-y-3">
              {loadingData && notifications.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="rounded-xl border border-zinc-100 bg-zinc-50 p-4">
                      <div className="h-4 w-1/3 animate-pulse rounded bg-zinc-200" />
                      <div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-zinc-100" />
                    </div>
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-zinc-900">No notifications yet</p>
                  <p className="mt-1 text-sm text-zinc-600">When there&apos;s an update for you, it will show up here.</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className={`rounded-xl border p-4 ${n.isRead ? "border-zinc-200 bg-white" : "border-zinc-300 bg-zinc-50"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {!n.isRead ? <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" /> : null}
                          <p className="truncate text-sm font-medium text-zinc-900">{n.title}</p>
                        </div>
                        <p className="mt-1 text-sm leading-6 text-zinc-600">{n.message}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                          <span>{formatDate(n.createdAt)}</span>
                          {n.type ? <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-zinc-600">{n.type}</span> : null}
                        </div>
                      </div>
                      {!n.isRead ? (
                        <button onClick={() => void onMarkOneRead(n.id)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900">
                          Mark read
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
            {notifications.length > 0 ? (
              <div className="mt-4 border-t border-zinc-100 pt-3">
                <Link href="/notifications" className="text-sm font-medium text-zinc-700 hover:text-zinc-950">View all notifications →</Link>
              </div>
            ) : null}
          </SectionCard>

          {recentPeople && recentPeople.items.length > 0 ? (
            <SectionCard title={recentPeople.title} description="Latest records in your scope." action={<Link href={recentPeople.href} className="text-sm font-medium text-zinc-700 hover:text-zinc-950">View all</Link>}>
              <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {recentPeople.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900">{item.primary}</p>
                      <p className="truncate text-xs text-zinc-500">{item.secondary}</p>
                    </div>
                    <p className="shrink-0 text-xs text-zinc-500">{item.meta}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          ) : null}

          {user?.role === "ADMIN" && recentSchools.length > 0 ? (
            <SectionCard title="Recent schools" description="Recently added schools on the platform." action={<Link href="/schools" className="text-sm font-medium text-zinc-700 hover:text-zinc-950">View all</Link>}>
              <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {recentSchools.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900">{s.name}</p>
                      <p className="truncate text-xs text-zinc-500">{s.address || s.email || "No address"}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-1 text-xs text-zinc-600">School</span>
                  </div>
                ))}
              </div>
            </SectionCard>
          ) : null}
        </div>

        <div className="space-y-4">
          <SectionCard title="Account" description="Your signed-in profile.">
            {user ? (
              <dl className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-sm text-zinc-500">Username</dt>
                  <dd className="text-sm font-medium text-zinc-900">{user.username}</dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-sm text-zinc-500">Email</dt>
                  <dd className="max-w-[14rem] break-all text-right text-sm font-medium text-zinc-900">{user.email}</dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-sm text-zinc-500">Role</dt>
                  <dd className="text-sm font-medium text-zinc-900">{roleLabel(user.role)}</dd>
                </div>
                {displaySchoolName ? (
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-sm text-zinc-500">School</dt>
                    <dd className="text-right text-sm font-medium text-zinc-900">{displaySchoolName}</dd>
                  </div>
                ) : null}
                {user?.role === "STUDENT" ? (
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-sm text-zinc-500">Class</dt>
                    <dd className="text-right text-sm font-medium text-zinc-900">{myClassName || (user.classId ? "Assigned" : "Not assigned")}</dd>
                  </div>
                ) : null}

              </dl>
            ) : (
              <p className="text-sm text-zinc-600">No session loaded.</p>
            )}
          </SectionCard>

          {school ? (
            <SectionCard title="School" description="Your school details.">
              <dl className="space-y-3">
                <div className="flex items-start justify-between gap-4"><dt className="text-sm text-zinc-500">Name</dt><dd className="text-right text-sm font-medium text-zinc-900">{school.name}</dd></div>
                <div className="flex items-start justify-between gap-4"><dt className="text-sm text-zinc-500">Address</dt><dd className="text-right text-sm text-zinc-700">{school.address || "—"}</dd></div>
                <div className="flex items-start justify-between gap-4"><dt className="text-sm text-zinc-500">Email</dt><dd className="text-right text-sm text-zinc-700 break-all">{school.email || "—"}</dd></div>
                <div className="flex items-start justify-between gap-4"><dt className="text-sm text-zinc-500">Phone</dt><dd className="text-right text-sm text-zinc-700">{school.phone || "—"}</dd></div>
              </dl>
            </SectionCard>
          ) : null}

          <SectionCard title="Quick actions" description="Common next steps.">
            <div className="space-y-2">
              {quickActions.map((action) => (
                <Link key={action.href + action.label} href={action.href} className="flex items-center justify-between rounded-xl border border-zinc-200 px-3 py-3 transition hover:bg-zinc-50">
                  <div>
                    <p className="text-sm font-medium text-zinc-900">{action.label}</p>
                    <p className="text-xs text-zinc-500">{action.description}</p>
                  </div>
                  <span className="text-zinc-400" aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
