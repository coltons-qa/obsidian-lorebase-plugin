import { describe, expect, it } from 'vitest';
import { formatSearchReleaseDate, getSearchCardMetadata } from '../src/modals/searchCardMetadata';

describe('search card release dates', () => {
    it('keeps the precision the provider gave', () => {
        expect(formatSearchReleaseDate('2007', 'en')).toBe('2007');
        expect(formatSearchReleaseDate('2007-10', 'en')).toBe('Oct 2007');
        expect(formatSearchReleaseDate('2007-10-26', 'en')).toBe('Oct 26, 2007');
    });

    it('drops an invalid day rather than rolling into the next month', () => {
        expect(formatSearchReleaseDate('2023-02-30', 'en')).toBe('Feb 2023');
    });

    it('shows unrecognized values as written', () => {
        expect(formatSearchReleaseDate('Coming soon', 'en')).toBe('Coming soon');
    });

    it('shows the date in place of the year and drops a subtitle that repeats it', () => {
        expect(getSearchCardMetadata({ year: '2007', released: '2007-10-26', subtitle: '2007', format: 'DLC' }))
            .toEqual({ meta: expect.stringMatching(/2007 \/ DLC$/), subtitle: '' });
    });

    it('falls back to the year and keeps other subtitles', () => {
        expect(getSearchCardMetadata({ year: '2007', subtitle: 'Valve' })).toEqual({ meta: '2007', subtitle: 'Valve' });
    });
});
