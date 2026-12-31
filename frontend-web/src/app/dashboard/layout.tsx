import type { ReactNode } from "react";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { LoadingBlock } from "@/components/ui";
import { Providers } from "@/components/providers";

// The dashboard is auth-gated and path-aware on the client, so it cannot be
// prerendered as an instant navigation shell.
export const instant = false;

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <DashboardShell>
        <Suspense fallback={<LoadingBlock label="Loading page…" />}>{children}</Suspense>
      </DashboardShell>
    </Providers>
  );
}
