export function readRetryAfter(response: Response) {
  const value = response.headers.get("Retry-After");
  return value && /^\d{1,5}$/.test(value) ? Number(value) : undefined;
}

export function rateLimitMessage(message: string, retryAfter?: number) {
  if (!retryAfter) return `${message} Please wait before trying again.`;
  const minutes = Math.ceil(retryAfter / 60);
  if (retryAfter < 60) return `${message} Try again in ${retryAfter} ${retryAfter === 1 ? "second" : "seconds"}.`;
  return `${message} Try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}
