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
