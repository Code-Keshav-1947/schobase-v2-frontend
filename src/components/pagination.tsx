"use client";

export function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) {
    return (
      <div className="flex items-center justify-between gap-4 border-t border-zinc-100 px-4 py-3 text-sm text-zinc-500">
        <span>{total} total</span>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-4 border-t border-zinc-100 px-4 py-3 text-sm">
      <span className="text-zinc-500">
        Page <span className="font-medium text-zinc-800">{page}</span> of{" "}
        <span className="font-medium text-zinc-800">{totalPages}</span> · {total} total
      </span>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}
