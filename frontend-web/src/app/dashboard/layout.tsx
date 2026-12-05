import type { ReactNode } from "react";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { LoadingBlock } from "@/components/ui";

// The dashboard is auth-gated and path-aware on the client, so it cannot be
// prerendered as an instant navigation shell.
export const instant = false;

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell>
      <Suspense fallback={<LoadingBlock label="Loading page…" />}>{children}</Suspense>
    </DashboardShell>
  );
}
