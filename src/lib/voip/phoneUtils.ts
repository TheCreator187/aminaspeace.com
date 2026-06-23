export function normalizeDialInput(raw: string): string {
  return raw.replace(/[^\d+*#]/g, "");
}

export function formatPhoneDisplay(raw: string): string {
  const d = normalizeDialInput(raw);
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 11 && d.startsWith("1")) {
    return `+1 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  }
  return raw.trim() || "—";
}

/** E.164-style number for tel: links — digits only after the + */
export function dialableNumber(raw: string): string | null {
  const digits = normalizeDialInput(raw);
  if (digits.length < 7) return null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return `+${digits}`;
}

export function buildTelHref(raw: string): string | null {
  const num = dialableNumber(raw);
  return num ? `tel:${num}` : null;
}

export function isMobileDialer(): boolean {
  return /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry/i.test(navigator.userAgent);
}

export function teamRoomId(a: string, b: string): string {
  const pair = [a, b].sort().join("--");
  return `team-${pair}`;
}
