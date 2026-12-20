/**
 * LOREBASE - Partial release dates
 *
 * Providers sometimes know a release only to the year, quarter or month. Frontmatter
 * always holds a full `released` date, filled in with the earliest missing part
 * (`2026` → `2026-01-01`, `2026-Q3` → `2026-07-01`, `2026-12` → `2026-12-01`), so
 * sorting, stats, Dataview and Bases keep working. A companion `released-precision`
 * key (`year`, `quarter` or `month`) records that the date was partial. An exact date
 * has no companion key. Same pattern as started and finished dates; see
 * `personalDates.ts`.
 */

export type ReleaseDatePrecision = 'year' | 'quarter' | 'month';

export interface StoredReleaseDate {
    /** Full date in YYYY-MM-DD form. */
    date: string;
    /** Set only when the date was partial. */
    precision: ReleaseDatePrecision | null;
}

function isValidDay(year: number, month: number, day: number): boolean {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Reads a stored precision value; anything other than `year`, `quarter` or `month` means exact. */
export function readReleasePrecision(value: unknown): ReleaseDatePrecision | null {
    const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return text === 'year' || text === 'quarter' || text === 'month' ? text : null;
}

/**
 * Turns a provider release value (`2026`, `2026-Q3`, `2026-12` or `2026-12-20`) into
 * what frontmatter stores. Returns null for empty or invalid input.
 */
export function toStoredReleaseDate(value: string | null | undefined): StoredReleaseDate | null {
    const text = (value ?? '').trim();
    if (!text) return null;
    if (/^[1-9]\d{3}$/.test(text)) return { date: `${text}-01-01`, precision: 'year' };
    const quarter = /^([1-9]\d{3})-Q([1-4])$/i.exec(text);
    if (quarter) {
        const month = (Number(quarter[2]) - 1) * 3 + 1;
        return { date: `${quarter[1]}-${String(month).padStart(2, '0')}-01`, precision: 'quarter' };
    }
    const month = /^([1-9]\d{3})-(\d{2})$/.exec(text);
    if (month) {
        const monthNumber = Number(month[2]);
        if (monthNumber < 1 || monthNumber > 12) return null;
        return { date: `${text}-01`, precision: 'month' };
    }
    const day = /^([1-9]\d{3})-(\d{2})-(\d{2})$/.exec(text);
    if (day && isValidDay(Number(day[1]), Number(day[2]), Number(day[3]))) return { date: text, precision: null };
    return null;
}
