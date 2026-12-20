import { i18n } from '../localization';
import type { Language } from '../types';

const LOCALES: Record<Language, string> = { en: 'en-US', ru: 'ru-RU', uk: 'uk-UA' };

/**
 * Formats a provider release date for a search card at the precision the
 * provider gave: `2007` stays a year, `2007-Q4` becomes "Q4 2007", `2007-10`
 * becomes "Oct 2007" and `2007-10-26` becomes "Oct 26, 2007". Anything else is
 * shown as written.
 */
export function formatSearchReleaseDate(raw: string, language: Language = i18n.getLanguage()): string {
    const value = raw.trim();
    const quarter = /^(\d{4})-Q([1-4])$/i.exec(value);
    if (quarter) return `Q${quarter[2]} ${quarter[1]}`;
    const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?(?:T.*)?$/.exec(value);
    if (!match) return value;
    const [, year, month, day] = match;
    if (!month || Number(month) < 1 || Number(month) > 12) return year;
    const date = new Date(`${year}-${month}-01T00:00:00Z`);
    const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
    const validDay = Boolean(day) && Number(day) >= 1 && Number(day) <= lastDay;
    if (validDay) date.setUTCDate(Number(day));
    return new Intl.DateTimeFormat(LOCALES[language] ?? LOCALES.en, {
        year: 'numeric',
        month: 'short',
        ...(validDay ? { day: 'numeric' as const } : {}),
        timeZone: 'UTC',
    }).format(date).replace(/\s*г\.$/, '');
}

/**
 * The meta row and subtitle for a search card. A release date, when the
 * provider gave one, replaces the bare year, and a subtitle that only repeats
 * the year or date is dropped.
 */
export function getSearchCardMetadata(item: {
    year?: string;
    released?: string;
    format?: string;
    status?: string;
    subtitle?: string;
}): { meta: string; subtitle: string } {
    const year = item.year?.trim() ?? '';
    const released = item.released?.trim() ?? '';
    const date = released ? formatSearchReleaseDate(released) : year;
    const parts = [date, item.format?.trim(), item.status?.trim()].filter((part): part is string => Boolean(part));
    let subtitle = item.subtitle?.trim() ?? '';
    if (released && (subtitle === released || subtitle === year)) subtitle = '';
    return { meta: parts.join(' / '), subtitle };
}
