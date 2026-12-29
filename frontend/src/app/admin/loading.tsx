export default function LoadingAdmin() {
  return (
    <main id="main-content" tabIndex={-1} aria-busy="true" className="space-y-5">
      <p role="status" className="sr-only">Loading admin data…</p>
      <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
        <div className="h-8 w-48 rounded-lg bg-[#dce8f9]" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((value) => <div key={value} className="h-24 rounded-xl border border-border bg-white" />)}
        </div>
        <div className="h-72 rounded-xl border border-border bg-white" />
      </div>
    </main>
  );
}
