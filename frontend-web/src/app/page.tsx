export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center px-6 py-16">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
          Campus Placement Management SaaS
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">CampusFlow</h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">
          Web application skeleton (Next.js App Router). Authentication, placement drives,
          applications, and admin workflows will be implemented in upcoming approved tasks.
        </p>
        <div className="mt-8 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <p className="text-sm font-medium text-slate-800">Task 1.1 status</p>
          <p className="mt-1 text-sm text-slate-600">
            Repo bootstrap complete. No business features implemented yet.
          </p>
        </div>
      </div>
    </main>
  );
}
