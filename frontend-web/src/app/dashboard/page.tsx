"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingBlock } from "@/components/ui";
import { useSession } from "@/components/session";
import { roleHomePath } from "@/lib/roles";

export default function DashboardPage() {
  const { me, loading } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (me) router.replace(roleHomePath(me.user.role));
  }, [me, router]);

  return <LoadingBlock label={loading ? "Loading your workspace…" : "Opening your dashboard…"} />;
}
