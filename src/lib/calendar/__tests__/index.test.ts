import { stripFunctionValuesDeep } from '$lib/persistent_save';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  getGregorianCalendar,
  getDayOfWeek,
  getMonthForDay,
  getEventsForDay,
  convertGregorianDateToCalendarDate,
} from '../index';
import type { Calendar } from '../index';

describe('Calendar utilities', () => {
  let calendar: Calendar;

  beforeEach(() => {
    calendar = getGregorianCalendar();
  });

  describe('getGregorianCalendar', () => {
    it('returns a valid Gregorian calendar object', () => {
      expect(calendar.yearLengthInDays).toBe(365);
      expect(calendar.dayLengthInHours).toBe(24);
      expect(calendar.daysOfWeek.length).toBe(7);
      expect(calendar.months.length).toBe(12);
    });
  });

  describe('getDayOfWeek', () => {
    it('returns correct day for dayOfYear', () => {
      expect(getDayOfWeek(calendar, 1).name).toBe('Sunday');
      expect(getDayOfWeek(calendar, 2).name).toBe('Monday');
      expect(getDayOfWeek(calendar, 7).name).toBe('Saturday');
      expect(getDayOfWeek(calendar, 8).name).toBe('Sunday');
    });
  });

  describe('getMonthForDay', () => {
    it('returns correct month for dayOfYear', () => {
      expect(getMonthForDay(calendar, 1).name).toBe('January');
      expect(getMonthForDay(calendar, 32).name).toBe('February');
      expect(getMonthForDay(calendar, 60).name).toBe('March');
      expect(getMonthForDay(calendar, 335).name).toBe('December');
    });
    it('throws error for out-of-range day', () => {
      expect(() => getMonthForDay(calendar, 0)).toThrow();
      expect(() => getMonthForDay(calendar, 366)).toThrow();
    });
  });

  describe('getEventsForDay', () => {
    it('returns events for a given day', () => {
      calendar.events = [
        { name: 'Test Event', description: 'desc', startDay: 10, endDay: 12 },
        { name: 'Other Event', description: 'desc', startDay: 12, endDay: 15 },
      ];
      expect(getEventsForDay(calendar, 11).length).toBe(1);
      expect(getEventsForDay(calendar, 12).length).toBe(2);
      expect(getEventsForDay(calendar, 16).length).toBe(0);
    });
  });

  describe('convertGregorianDateToCalendarDate', () => {
    it('maps January 1 of year zero to the first day, including after persistence', () => {
      const restored: Calendar = JSON.parse(JSON.stringify(stripFunctionValuesDeep(calendar)));
      const epoch = { year: 0, month: 1, day: 1 };
      expect(restored.gregorianBaseDate).toEqual(epoch);
      expect(convertGregorianDateToCalendarDate(epoch, restored)).toMatchObject({
        year: 0,
        dayOfYear: 1,
        month: { name: 'January' },
        dayOfMonth: 1,
        dayOfWeek: { name: 'Sunday' },
      });
    });

    it.each(['1970-01-01T00:30:00Z', '1970-01-01T22:00:00Z', '1969-12-31T21:00:00-03:30'])(
      'uses the UTC day of the instant %s',
      (instant) => {
        // 719,528 Gregorian days since the anchor, mapped into fixed 365-day years.
        expect(convertGregorianDateToCalendarDate(new Date(instant), calendar)).toMatchObject({
          year: 1971,
          dayOfYear: 114,
          month: { name: 'April' },
          dayOfMonth: 24,
        });
      },
    );

    it.each([
      [0, 3],
      [99, 2],
      [1900, 2],
      [2000, 3],
    ])('counts the days from February 28 to March 1 in year %i', (year, expectedDay) => {
      calendar.gregorianBaseDate = { year, month: 2, day: 28 };
      expect(
        convertGregorianDateToCalendarDate({ year, month: 3, day: 1 }, calendar).dayOfYear,
      ).toBe(expectedDay);
    });

    it('maps the day before the anchor to the end of the preceding calendar year', () => {
      expect(
        convertGregorianDateToCalendarDate({ year: -1, month: 12, day: 31 }, calendar),
      ).toMatchObject({ year: -1, dayOfYear: 365, dayOfMonth: 31 });
    });

    it('rejects an invalid input date', () => {
      expect(() =>
        convertGregorianDateToCalendarDate({ year: 2000, month: 13, day: 1 }, calendar),
      ).toThrow('valid Gregorian date');
    });

    it('throws if calendar has no base date', () => {
      calendar.gregorianBaseDate = null;
      expect(() => convertGregorianDateToCalendarDate(new Date(), calendar)).toThrow();
    });
  });
});
