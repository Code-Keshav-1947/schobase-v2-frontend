import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { APP_NAME } from "@/lib/api";

function LoginFormFallback() {
  return (
    <div className="mt-8 space-y-5" aria-hidden="true">
      <div className="h-16 animate-pulse rounded-xl bg-zinc-100" />
      <div className="h-16 animate-pulse rounded-xl bg-zinc-100" />
      <div className="h-10 animate-pulse rounded-xl bg-zinc-200" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl items-center px-4 py-10 sm:px-6">
        <div className="grid w-full overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm lg:grid-cols-[1.1fr_0.9fr]">
          <section className="hidden border-r border-zinc-200 bg-zinc-950 p-10 text-white lg:flex lg:flex-col lg:justify-between">
            <div>
              <div className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-200">
                {APP_NAME}
              </div>
              <h1 className="mt-6 max-w-md text-4xl font-semibold leading-tight tracking-tight">
                Manage your school operations in one place.
              </h1>
              <p className="mt-4 max-w-md text-sm leading-6 text-zinc-300">
                Secure access for administrators, teachers, and students with role-based
                permissions and centralized records.
              </p>
            </div>
            <div className="space-y-3 text-sm text-zinc-300">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>Secure authentication and role-based access</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>Schools, classes, teachers, students, and notifications</span>
              </div>
            </div>
          </section>

          <section className="p-6 sm:p-10">
            <div className="mx-auto w-full max-w-md">
              <div className="lg:hidden">
                <p className="text-sm font-medium text-zinc-500">{APP_NAME}</p>
              </div>
              <p className="text-sm font-medium text-zinc-500">Welcome back</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">
                Sign in to your account
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-600">
                Enter your credentials to continue to the dashboard.
              </p>

              <Suspense fallback={<LoginFormFallback />}>
                <LoginForm />
              </Suspense>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
