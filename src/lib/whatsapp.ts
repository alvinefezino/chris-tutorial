export function getWhatsAppGroupUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:"
      || url.hostname !== "chat.whatsapp.com"
      || url.port
      || url.username
      || url.password
      || !/^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
