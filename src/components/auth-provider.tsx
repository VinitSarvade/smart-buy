"use client";

import { useEffect, type ReactNode } from "react";

import { authClient, ensureSession } from "@/lib/auth-client";

type Props = {
  children: ReactNode;
};

export function AuthProvider({ children }: Props) {
  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    if (isPending) return;
    if (!session) {
      ensureSession();
    }
  }, [session, isPending]);

  return <>{children}</>;
}
