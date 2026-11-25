/**
 * Converts a typed phone number to international E.164 form for SMS sign-in.
 * Local Egyptian numbers (01xxxxxxxxx) get the +20 country code; numbers already
 * starting with + or 00 keep their own country code.
 */
export function normalizePhone(input: string): string | null {
  const raw = input.replace(/[\s\-()]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  let digits: string;
  if (raw.startsWith("+")) digits = raw.slice(1);
  else if (raw.startsWith("00")) digits = raw.slice(2);
  else if (/^01\d{9}$/.test(raw)) digits = `20${raw.slice(1)}`;
  else if (/^1\d{9}$/.test(raw)) digits = `20${raw}`;
  else digits = raw;
  if (!/^\d{8,15}$/.test(digits)) return null;
  return `+${digits}`;
}
