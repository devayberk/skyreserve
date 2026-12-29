"use client";

let pendingMutation: Promise<unknown> = Promise.resolve();

export async function withBrowserSessionLock<T>(action: () => Promise<T>): Promise<T> {
  if (navigator.locks) {
    return await navigator.locks.request("skyreserve-session", action);
  }

  const result = pendingMutation.then(action);
  pendingMutation = result.catch(() => undefined);
  return result;
}
