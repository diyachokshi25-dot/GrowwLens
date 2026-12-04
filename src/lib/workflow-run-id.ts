export function getWeeklyRunId(date: string): string {
  const dateValue = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(dateValue.getTime()) || dateValue.toISOString().slice(0, 10) !== date) {
    throw new Error("A valid ISO date is required to create a weekly run ID.");
  }
  const weekdayFromMonday = (dateValue.getUTCDay() + 6) % 7;
  dateValue.setUTCDate(dateValue.getUTCDate() - weekdayFromMonday);
  const weekDigits = dateValue.toISOString().slice(0, 10).replace(/-/g, "");
  return `7d9e3a18-4f20-5a00-8000-${weekDigits}0000`;
}

export async function getWeeklySendRunId(
  date: string,
  email: { recipient: string; subject: string; body: string },
): Promise<string> {
  const weeklyRunId = getWeeklyRunId(date);
  const content = [
    weeklyRunId,
    email.recipient.trim().toLowerCase(),
    email.subject,
    email.body,
  ].join("\n");
  const digest = new Uint8Array(
    await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(content),
    ),
  );
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = Array.from(digest.slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
