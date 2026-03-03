"use client";

import { createAuthClient } from "better-auth/react";
import { anonymousClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  plugins: [anonymousClient()],
});

let pendingSession: Promise<void> | undefined;

// Concurrent callers share one request, so a first visit creates one anonymous user.
export function ensureSession() {
  pendingSession ??= authClient
    .getSession()
    .then(async ({ data }) => {
      if (!data) await authClient.signIn.anonymous();
    })
    .finally(() => {
      pendingSession = undefined;
    });
  return pendingSession;
}
