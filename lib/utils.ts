/** Convert kobo to naira and format as ₦ string */
export function formatNaira(kobo: number): string {
  const naira = (kobo ?? 0) / 100;
  const sign = naira < 0 ? "-" : "";
  const abs = Math.abs(naira);
  const whole = Math.floor(abs);
  const fraction = Math.round((abs - whole) * 100)
    .toString()
    .padStart(2, "0");
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}₦${grouped}.${fraction}`;
}

/**
 * Normalise Nigerian phone input to +234… — accepts local 0XX…, 234…, +234…
 * and bare 10-digit numbers.
 */
export function normalizePhoneNumber(input: string): string {
  const digits = String(input ?? "").replace(/[\s\-().]/g, "");
  if (/^\+234\d{10}$/.test(digits)) return digits;
  if (/^234\d{10}$/.test(digits)) return `+${digits}`;
  if (/^0\d{10}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^[789]\d{9}$/.test(digits)) return `+234${digits}`;
  return digits;
}

/** Generate a UUID v4 for idempotency keys */
/** Nigerian phone prefixes per network, keyed by the first 4 local digits. */
const NIGERIAN_PREFIXES: Record<string, string> = {
  "0803": "MTN", "0806": "MTN", "0703": "MTN", "0706": "MTN", "0704": "MTN",
  "0810": "MTN", "0813": "MTN", "0814": "MTN", "0816": "MTN",
  "0903": "MTN", "0906": "MTN", "0913": "MTN", "0916": "MTN",
  "0802": "AIRTEL", "0808": "AIRTEL", "0708": "AIRTEL", "0701": "AIRTEL",
  "0812": "AIRTEL", "0901": "AIRTEL", "0902": "AIRTEL", "0904": "AIRTEL",
  "0907": "AIRTEL", "0912": "AIRTEL",
  "0805": "GLO", "0807": "GLO", "0705": "GLO", "0811": "GLO", "0815": "GLO",
  "0905": "GLO", "0915": "GLO",
  "0809": "9MOBILE", "0817": "9MOBILE", "0818": "9MOBILE", "0908": "9MOBILE", "0909": "9MOBILE",
};

/** Guess the Nigerian network code (MTN, AIRTEL, GLO, 9MOBILE) from a number. */
export function detectNigerianNetwork(input: string): string | null {
  const normalised = normalizePhoneNumber(input);
  if (!/^\+234\d{10}$/.test(normalised)) return null;
  const local = `0${normalised.slice(4)}`;
  return NIGERIAN_PREFIXES[local.slice(0, 4)] ?? null;
}

export function generateIdempotencyKey(): string {
  // RFC4122 version 4 via Math.random — sufficient for idempotency uniqueness
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Format date for display */
export function formatDate(date: string | Date): string {
  const d = new Date(date);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n: number) => n.toString().padStart(2, "0");
  let hours = d.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} · ${pad(hours)}:${pad(d.getMinutes())} ${ampm}`;
}

export function initials(firstName?: string, lastName?: string): string {
  return `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase() || "?";
}

/** Support staff, admins and super admins manage tickets. They do not send customer requests. */
export function canManageSupport(user?: { role?: string; roles?: string[] } | null): boolean {
  if (!user) return false;
  const roles = user.roles?.length ? user.roles : user.role ? [user.role] : [];
  return roles.some((role) => role === "SUPPORT" || role === "ADMIN" || role === "SUPER_ADMIN");
}
