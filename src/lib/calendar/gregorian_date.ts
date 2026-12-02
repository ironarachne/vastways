/** Proleptic Gregorian date with astronomical year numbering and 1-based months and days. */
export type GregorianDate = {
  year: number;
  month: number;
  day: number;
};

/** Whole days since 0001-01-01, or null for an invalid civil date. */
export function gregorianDayNumber({ year, month, day }: GregorianDate): number | null {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  if (!Number.isInteger(day) || day < 1 || day > monthLengths[month - 1]) {
    return null;
  }

  const previousYear = year - 1;
  const leapDays =
    Math.floor(previousYear / 4) - Math.floor(previousYear / 100) + Math.floor(previousYear / 400);
  const daysBeforeMonth = monthLengths.slice(0, month - 1).reduce((sum, length) => sum + length, 0);
  const dayNumber = 365 * previousYear + leapDays + daysBeforeMonth + day - 1;
  return Number.isSafeInteger(dayNumber) ? dayNumber : null;
}
