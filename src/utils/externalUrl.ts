// Keep the original spelling of signed pool links. Never repair an invalid URL into a clickable one.
export function externalUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const raw = value.trim();
  if (!/^https?:\/\/[^/\\]/i.test(raw) || /[\\\p{Cc}]/u.test(raw)) return;
  try {
    const url = new URL(raw);
    if (url.hostname && !url.username && !url.password) return raw;
  } catch {
    return;
  }
}
