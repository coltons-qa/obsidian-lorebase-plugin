/**
 * LOREBASE - Partial personal dates
 *
 * Started and finished dates can be known only to the year or month. Frontmatter always
 * holds a full date, filled in with the earliest missing part (`2026` → `2026-01-01`,
 * `2026-12` → `2026-12-01`), so sorting, stats, Dataview and Bases keep working. A
 * companion `<field>-precision` key (`year` or `month`) records that the date was
 * partial, so the editor can show it the way it was entered. An exact date has no
 * companion key.
 */

export type PartialDatePrecision = 'year' | 'month';

export interface StoredPersonalDate {
    /** Full date in YYYY-MM-DD form. */
    date: string;
    /** Set only when the date was partial. */
    precision: PartialDatePrecision | null;
}

function isValidDay(year: number, month: number, day: number): boolean {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Reads a stored precision value; anything other than `year` or `month` means exact. */
export function readDatePrecision(value: unknown): PartialDatePrecision | null {
    const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return text === 'year' || text === 'month' ? text : null;
}

/**
 * Turns an editor value (`2026`, `2026-12` or `2026-12-20`) into what frontmatter stores.
 * Returns null for empty or invalid input.
 */
export function toStoredPersonalDate(value: string | null | undefined): StoredPersonalDate | null {
    const text = (value ?? '').trim();
    if (!text) return null;
    if (/^[1-9]\d{3}$/.test(text)) return { date: `${text}-01-01`, precision: 'year' };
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

/**
 * The editor value for a stored date: `2026` or `2026-12` when the precision key says the
 * date was partial and the date still has the filled-in shape, otherwise the full date.
 * A date edited by hand to a specific day stops counting as partial, and the next save
 * from the editor drops the precision key.
 */
export function toEditorPersonalDate(date: string | null | undefined, precision: unknown): string {
    const text = (date ?? '').trim();
    const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!full) return text;
    const level = readDatePrecision(precision);
    if (level === 'year' && full[2] === '01' && full[3] === '01') return full[1];
    if (level === 'month' && full[3] === '01') return `${full[1]}-${full[2]}`;
    return text;
}

/** Whether an editor value is a partial date (`2026` or `2026-12`). */
export function isPartialPersonalDate(value: string | null | undefined): boolean {
    return /^\d{4}(?:-\d{2})?$/.test((value ?? '').trim());
}
