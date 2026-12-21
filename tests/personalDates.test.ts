import { afterEach, describe, expect, it } from 'vitest';
import { i18n } from '../src/localization';
import { formatPartialDateForInput, parseManualPartialDate } from '../src/modals/HierarchicalDatePicker';
import { AnimeService } from '../src/services/AnimeService';
import { GameService } from '../src/services/GameService';
import { ReadingService } from '../src/services/ReadingService';
import { VideoService } from '../src/services/VideoService';
import type { AnimeItem, BookItem, GameItem, MovieItem } from '../src/types';
import { readDatePrecision, toEditorPersonalDate, toStoredPersonalDate } from '../src/utils/personalDates';
import { createMetadataService, createMockApp, createMockFile } from './helpers/testHelpers';

afterEach(() => i18n.setLanguage('en'));

describe('toStoredPersonalDate', () => {
    it('fills a year with January 1st', () => {
        expect(toStoredPersonalDate('2026')).toEqual({ date: '2026-01-01', precision: 'year' });
    });

    it('fills a year and month with the 1st', () => {
        expect(toStoredPersonalDate('2026-12')).toEqual({ date: '2026-12-01', precision: 'month' });
    });

    it('keeps a full date exact', () => {
        expect(toStoredPersonalDate('2026-12-20')).toEqual({ date: '2026-12-20', precision: null });
    });

    it.each(['', '   ', null, undefined])('returns null for empty input %j', value => {
        expect(toStoredPersonalDate(value)).toBeNull();
    });

    it.each(['2026-13', '2026-00', '2026-02-30', 'soon', '0999'])('rejects %s', value => {
        expect(toStoredPersonalDate(value)).toBeNull();
    });
});

describe('toEditorPersonalDate', () => {
    it('shows a year-precision date as the year', () => {
        expect(toEditorPersonalDate('2026-01-01', 'year')).toBe('2026');
    });

    it('shows a month-precision date as year and month', () => {
        expect(toEditorPersonalDate('2026-12-01', 'month')).toBe('2026-12');
    });

    it('shows a date with no precision as the full date', () => {
        expect(toEditorPersonalDate('2026-01-01', null)).toBe('2026-01-01');
    });

    it('treats a date edited by hand to a specific day as exact', () => {
        expect(toEditorPersonalDate('2026-05-14', 'year')).toBe('2026-05-14');
        expect(toEditorPersonalDate('2026-12-20', 'month')).toBe('2026-12-20');
    });

    it('ignores an unknown precision value', () => {
        expect(toEditorPersonalDate('2026-01-01', 'decade')).toBe('2026-01-01');
    });

    it('round-trips through the stored form', () => {
        for (const value of ['2026', '2026-12', '2026-12-20']) {
            const stored = toStoredPersonalDate(value)!;
            expect(toEditorPersonalDate(stored.date, stored.precision)).toBe(value);
        }
    });
});

describe('readDatePrecision', () => {
    it.each([['year', 'year'], ['Month', 'month'], [' year ', 'year'], ['day', null], [3, null], [null, null]])(
        'reads %j as %j',
        (value, expected) => expect(readDatePrecision(value)).toBe(expected)
    );
});

describe('date picker partial input', () => {
    it.each([
        ['2026', '2026'],
        ['2026-12', '2026-12'],
        ['2026/3', '2026-03'],
        ['12/2026', '2026-12'],
        ['12.2026', '2026-12'],
    ])('reads typed %s as %s', (typed, expected) => {
        expect(parseManualPartialDate(typed)).toBe(expected);
    });

    it.each(['13/2026', '2026-13', '26', '12/26', '2026-12-20'])('rejects typed %s', typed => {
        expect(parseManualPartialDate(typed)).toBeNull();
    });

    it('shows partial values in the order full dates use', () => {
        expect(formatPartialDateForInput('2026')).toBe('2026');
        expect(formatPartialDateForInput('2026-12')).toBe('12/2026');
        i18n.setLanguage('ru');
        expect(formatPartialDateForInput('2026-12')).toBe('12.2026');
    });

    it('leaves full dates to the normal formatting', () => {
        expect(formatPartialDateForInput('2026-12-20')).toBeNull();
    });
});

function mockApp(path: string, frontmatter: Record<string, unknown>) {
    const file = createMockFile(path, 'Note');
    const app = createMockApp({ [file.path]: { frontmatter } });
    app.vault.getAbstractFileByPath = () => file;
    app.fileManager.processFrontMatter = async (_file, handler) => handler(frontmatter);
    return { app, file };
}

describe('services store partial dates with a precision key', () => {
    it('games: writes the full date and precision, reads the precision back', async () => {
        const frontmatter: Record<string, unknown> = { type: 'game', title: 'Hades', status: 'completed' };
        const { app, file } = mockApp('Library/Hades.md', frontmatter);
        const service = new GameService(app, createMetadataService(app));
        const game = service.parseGameFromCache(file) as GameItem;

        await service.updateGame(game, {
            started: '2026-01-01', startedPrecision: 'year',
            finished: '2026-12-01', finishedPrecision: 'month',
        });
        expect(frontmatter).toMatchObject({
            started: '2026-01-01', 'started-precision': 'year',
            finished: '2026-12-01', 'finished-precision': 'month',
        });

        const reread = service.parseGameFromCache(file) as GameItem;
        expect(reread.startedPrecision).toBe('year');
        expect(reread.finishedPrecision).toBe('month');
    });

    it('games: an exact date clears the precision key', async () => {
        const frontmatter: Record<string, unknown> = {
            type: 'game', title: 'Hades', started: '2026-01-01', 'started-precision': 'year',
            finished: '2026-12-01', 'finished-precision': 'month',
        };
        const { app, file } = mockApp('Library/Hades.md', frontmatter);
        const service = new GameService(app, createMetadataService(app));
        const game = service.parseGameFromCache(file) as GameItem;

        await service.updateGame(game, { started: '2026-03-14', finished: '2026-12-20' });
        expect(frontmatter.started).toBe('2026-03-14');
        expect(frontmatter).not.toHaveProperty('started-precision');
        expect(frontmatter).not.toHaveProperty('finished-precision');
    });

    it('games: a completion timestamp clears the finished precision', async () => {
        const frontmatter: Record<string, unknown> = {
            type: 'game', title: 'Hades', finished: '2026-01-01', 'finished-precision': 'year',
        };
        const { app, file } = mockApp('Library/Hades.md', frontmatter);
        const service = new GameService(app, createMetadataService(app));
        const game = service.parseGameFromCache(file) as GameItem;

        await service.updateGame(game, { dateCompleted: Date.UTC(2026, 4, 2) });
        expect(frontmatter).not.toHaveProperty('finished-precision');
    });

    it('movies: writes and reads the precision keys', async () => {
        const frontmatter: Record<string, unknown> = { type: 'movie', title: 'Dune' };
        const { app, file } = mockApp('Library/Dune.md', frontmatter);
        const service = new VideoService(app, 'movie', 'Library', createMetadataService(app));
        const item = service.parseFromCache(file) as MovieItem;

        await service.updateItem(item, { finished: '2026-12-01', finishedPrecision: 'month' });
        expect(frontmatter).toMatchObject({ finished: '2026-12-01', 'finished-precision': 'month' });
        expect((service.parseFromCache(file) as MovieItem).finishedPrecision).toBe('month');
    });

    it('books: writes and reads the precision keys', async () => {
        const frontmatter: Record<string, unknown> = { type: 'book', title: 'Dune' };
        const { app, file } = mockApp('Library/Dune Book.md', frontmatter);
        const service = new ReadingService(app, 'book', 'Library', createMetadataService(app));
        const item = service.parseFromCache(file) as BookItem;

        await service.updateItem(item, { started: '2026-01-01', startedPrecision: 'year' });
        expect(frontmatter).toMatchObject({ started: '2026-01-01', 'started-precision': 'year' });
        expect((service.parseFromCache(file) as BookItem).startedPrecision).toBe('year');
    });

    it('anime: writes and reads the precision keys', async () => {
        const frontmatter: Record<string, unknown> = { type: 'anime', title: 'Frieren' };
        const { app, file } = mockApp('Anime/Frieren.md', frontmatter);
        const service = new AnimeService(app, createMetadataService(app));

        await service.updateAnime({ filePath: file.path } as AnimeItem, {
            finished: '2026-12-01', finishedPrecision: 'month',
        });
        expect(frontmatter).toMatchObject({ finished: '2026-12-01', 'finished-precision': 'month' });

        await service.updateAnime({ filePath: file.path } as AnimeItem, { finished: '2026-12-20' });
        expect(frontmatter).not.toHaveProperty('finished-precision');
    });
});
