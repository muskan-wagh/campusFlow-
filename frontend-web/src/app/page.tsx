import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center px-6 py-16">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
          Campus Placement Management SaaS
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">CampusFlow</h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">
          Sign in with your college email to access placement drives, applications, and role-based dashboards.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/login" className="rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white">
            Sign in
          </Link>
          <Link href="/dashboard" className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800">
            Dashboard
          </Link>
        </div>
        <div className="mt-8 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <p className="text-sm font-medium text-slate-800">Authentication</p>
          <p className="mt-1 text-sm text-slate-600">
            Cognito email OTP login (Task 2.x). Configure <code>NEXT_PUBLIC_COGNITO_CLIENT_ID</code> to enable real sign-in.
          </p>
        </div>
      </div>
    </main>
  );
}
