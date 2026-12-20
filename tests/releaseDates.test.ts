import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/constants';
import { formatSearchReleaseDate } from '../src/modals/searchCardMetadata';
import { GameService } from '../src/services/GameService';
import { IntegrationService } from '../src/services/IntegrationService';
import { synchronizeProviderMetadata } from '../src/services/integrations/enrichment';
import type { JsonFetcher } from '../src/services/integrations/providers/common';
import { getIgdbDetails, getIgdbReleaseValue, searchIgdb } from '../src/services/integrations/providers/igdb';
import type { MediaKind, MediaSourceSelection } from '../src/services/integrations/types';
import type { GameItem } from '../src/types';
import { readReleasePrecision, toStoredReleaseDate } from '../src/utils/releaseDates';
import { createMetadataService, createMockApp, createMockFile } from './helpers/testHelpers';

// 2026-07-01T00:00:00Z, the start of Q3 2026, as IGDB stores a quarter date.
const Q3_2026 = 1782864000;

describe('toStoredReleaseDate', () => {
    it.each([
        ['2026', { date: '2026-01-01', precision: 'year' }],
        ['2026-Q1', { date: '2026-01-01', precision: 'quarter' }],
        ['2026-Q3', { date: '2026-07-01', precision: 'quarter' }],
        ['2026-q4', { date: '2026-10-01', precision: 'quarter' }],
        ['2026-12', { date: '2026-12-01', precision: 'month' }],
        ['2026-12-20', { date: '2026-12-20', precision: null }],
    ])('stores %s as a full date', (value, expected) => {
        expect(toStoredReleaseDate(value)).toEqual(expected);
    });

    it.each(['', null, undefined, 'TBD', '2026-Q5', '2026-13', '2026-02-30'])('returns null for %j', (value) => {
        expect(toStoredReleaseDate(value)).toBeNull();
    });

    it('reads only known precision values', () => {
        expect(readReleasePrecision('Quarter')).toBe('quarter');
        expect(readReleasePrecision('day')).toBeNull();
        expect(readReleasePrecision(3)).toBeNull();
    });
});

describe('IGDB release dates', () => {
    const row = (format: string | null, extra: Record<string, unknown> = {}) => ({
        first_release_date: Q3_2026,
        release_dates: [{ date: Q3_2026, y: 2026, m: 7, ...(format ? { date_format: { format } } : {}), ...extra }],
    });

    it('reads the precision from date_format', () => {
        expect(getIgdbReleaseValue(row('YYYYMMMMDD'))).toBe('2026-07-01');
        expect(getIgdbReleaseValue(row('YYYYMMMM'))).toBe('2026-07');
        expect(getIgdbReleaseValue(row('YYYYQ3'))).toBe('2026-Q3');
        expect(getIgdbReleaseValue(row('YYYY'))).toBe('2026');
        expect(getIgdbReleaseValue(row('TBD'))).toBe('');
    });

    it('falls back to the older category field', () => {
        expect(getIgdbReleaseValue(row(null, { category: 0 }))).toBe('2026-07-01');
        expect(getIgdbReleaseValue(row(null, { category: 1 }))).toBe('2026-07');
        expect(getIgdbReleaseValue(row(null, { category: 2 }))).toBe('2026');
        expect(getIgdbReleaseValue(row(null, { category: 5 }))).toBe('2026-Q3');
        expect(getIgdbReleaseValue(row(null, { category: 7 }))).toBe('');
    });

    it('uses the release row matching the first release date', () => {
        expect(getIgdbReleaseValue({
            first_release_date: Q3_2026,
            release_dates: [
                { date: 1798761600, y: 2027, date_format: { format: 'YYYY' } },
                { date: Q3_2026, y: 2026, date_format: { format: 'YYYYQ3' } },
            ],
        })).toBe('2026-Q3');
    });

    it('uses first_release_date when there are no release rows', () => {
        expect(getIgdbReleaseValue({ first_release_date: 1193356800 })).toBe('2007-10-26');
        expect(getIgdbReleaseValue({})).toBe('');
    });

    const fetcher = (game: Record<string, unknown>): JsonFetcher => async (url) =>
        url.includes('oauth2/token') ? { access_token: 'token' } : [{ id: 1, name: 'Upcoming', ...game }];

    it('stores a partial date as a full date plus precision in details', async () => {
        const details = await getIgdbDetails(fetcher(row('YYYYQ3')), '1', 'client', 'secret');
        expect(details).toMatchObject({ released: '2026-07-01', releasedPrecision: 'quarter', year: '2026' });
    });

    it('leaves a TBD release date blank', async () => {
        const details = await getIgdbDetails(fetcher(row('TBD')), '1', 'client', 'secret');
        expect(details).toMatchObject({ released: '', releasedPrecision: null });
    });

    it('keeps exact dates without a precision', async () => {
        const details = await getIgdbDetails(fetcher(row('YYYYMMMMDD')), '1', 'client', 'secret');
        expect(details).toMatchObject({ released: '2026-07-01', releasedPrecision: null });
    });

    it('gives search results the partial value for the card', async () => {
        const [result] = await searchIgdb(fetcher(row('YYYYQ3')), 'Upcoming', 'client', 'secret');
        expect(result).toMatchObject({ released: '2026-Q3', year: '2026' });
        expect(formatSearchReleaseDate(result.released!, 'en')).toBe('Q3 2026');
    });
});

describe('refresh keeps released-precision in step with released', () => {
    const source = { provider: 'igdb' as const, id: '1' };

    it('adds the precision with a partial release date', () => {
        const result = synchronizeProviderMetadata(
            { type: 'game' },
            { released: '2026-07-01', released_precision: 'quarter' },
            source,
            { kind: 'games' }
        );
        expect(result.patch).toMatchObject({ released: '2026-07-01', 'released-precision': 'quarter' });
    });

    it('removes the precision once the provider has an exact date', () => {
        const first = synchronizeProviderMetadata({ type: 'game' }, { released: '2026-07-01', released_precision: 'quarter' }, source, { kind: 'games' });
        const next = synchronizeProviderMetadata(first.values, { released: '2026-07-15', released_precision: null }, source, { kind: 'games' });
        expect(next.patch.released).toBe('2026-07-15');
        expect(next.patch).toHaveProperty('released-precision', null);
        expect(next.values).not.toHaveProperty('released-precision');
    });

    it('removes the precision when the date stays the same but becomes exact', () => {
        const first = synchronizeProviderMetadata({ type: 'game' }, { released: '2026-07-01', released_precision: 'quarter' }, source, { kind: 'games' });
        const next = synchronizeProviderMetadata(first.values, { released: '2026-07-01', released_precision: null }, source, { kind: 'games' });
        expect(next.patch).toHaveProperty('released-precision', null);
    });

    it('leaves a release date and precision edited by hand alone', () => {
        const first = synchronizeProviderMetadata({ type: 'game' }, { released: '2026-07-01', released_precision: 'quarter' }, source, { kind: 'games' });
        const edited: Record<string, unknown> = { ...first.values, released: '2026-08-20' };
        delete edited['released-precision'];
        const next = synchronizeProviderMetadata(edited, { released: '2026-10-01', released_precision: 'month' }, source, { kind: 'games' });
        expect(next.values.released).toBe('2026-08-20');
        expect(next.patch).not.toHaveProperty('released-precision');
    });

    it('sends the precision from IGDB details on refresh', async () => {
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.integrations!.enabled = true;
        settings.integrations!.providers.igdb.enabled = true;
        settings.integrations!.providers.igdb.apiKey = 'client-id';
        settings.integrations!.providers.igdb.clientSecret = 'client-secret';
        const service = new IntegrationService(createMockApp({}), () => settings);
        const internals = service as unknown as { jsonFetcher: JsonFetcher; fetchDlcForSource: () => Promise<[]> };
        internals.jsonFetcher = async (url) => url.includes('oauth2/token')
            ? { access_token: 'token' }
            : [{ id: 1, name: 'Upcoming', first_release_date: Q3_2026, release_dates: [{ date: Q3_2026, y: 2026, date_format: { format: 'YYYYQ3' } }] }];
        internals.fetchDlcForSource = async () => [];

        const patch = await service.getMediaEnrichment('games', { id: '1', provider: 'igdb', title: 'Upcoming' } as MediaSourceSelection);
        expect(patch?.values).toMatchObject({ released: '2026-07-01', released_precision: 'quarter' });
    });
});

describe('new notes get released-precision after rendering', () => {
    const service = new IntegrationService(createMockApp({}), () => structuredClone(DEFAULT_SETTINGS));
    const add = (kind: MediaKind, content: string, precision: unknown) =>
        (service as unknown as { addReleasedPrecision: (k: MediaKind, c: string, p: unknown) => string })
            .addReleasedPrecision(kind, content, precision);

    it('adds the key next to a release date', () => {
        expect(add('games', '---\ntitle: "Upcoming"\nreleased: "2026-07-01"\n---\n', 'quarter'))
            .toBe('---\ntitle: "Upcoming"\nreleased: "2026-07-01"\nreleased-precision: "quarter"\n---\n');
    });

    it('skips notes without a release date, exact dates and other kinds', () => {
        const blank = '---\ntitle: "Upcoming"\nreleased: ""\n---\n';
        expect(add('games', blank, 'quarter')).toBe(blank);
        expect(add('games', '---\ntitle: "Upcoming"\n---\n', 'quarter')).toBe('---\ntitle: "Upcoming"\n---\n');
        expect(add('games', '---\nreleased: "2026-07-01"\n---\n', null)).toBe('---\nreleased: "2026-07-01"\n---\n');
        expect(add('movies', '---\nreleased: 2026-07-01\n---\n', 'quarter')).toBe('---\nreleased: 2026-07-01\n---\n');
    });
});

describe('GameService release precision', () => {
    function setup(frontmatter: Record<string, unknown>) {
        const file = createMockFile('Library/Upcoming.md', 'Note');
        const app = createMockApp({ [file.path]: { frontmatter } });
        app.vault.getAbstractFileByPath = () => file;
        app.fileManager.processFrontMatter = async (_file, handler) => handler(frontmatter);
        const service = new GameService(app, createMetadataService(app));
        return { service, game: service.parseGameFromCache(file) as GameItem };
    }

    it('reads the precision and keeps it when saved with the same precision', async () => {
        const frontmatter: Record<string, unknown> = { type: 'game', title: 'Upcoming', released: '2026-07-01', 'released-precision': 'quarter' };
        const { service, game } = setup(frontmatter);
        expect(game.releasedPrecision).toBe('quarter');

        await service.updateGame(game, { releaseDate: '2026-07-01', releasedPrecision: 'quarter' });
        expect(frontmatter['released-precision']).toBe('quarter');
    });

    it('clears the precision when a release date is saved without one', async () => {
        const frontmatter: Record<string, unknown> = { type: 'game', title: 'Upcoming', released: '2026-07-01', 'released-precision': 'quarter' };
        const { service, game } = setup(frontmatter);

        await service.updateGame(game, { releaseDate: '2026-07-18' });
        expect(frontmatter.released).toBe('2026-07-18');
        expect(frontmatter).not.toHaveProperty('released-precision');
    });
});
