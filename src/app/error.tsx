"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-6">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-medium text-zinc-500">Something went wrong</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">Unexpected error</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          An error occurred while loading this page. You can try again.
        </p>
        <button
          onClick={() => reset()}
          className="mt-6 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
