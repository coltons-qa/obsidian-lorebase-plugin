import { describe, expect, it } from 'vitest';
import { getTvmazeDetails, searchTvmaze } from '../src/services/integrations/providers/tvmaze';
import type { JsonFetcher } from '../src/services/integrations/providers/common';

describe('TVmaze provider', () => {
    it('imports directors from crew rather than leaving the field empty', async () => {
        const details = await getTvmazeDetails(async (url) => {
            expect(url).toContain('embed[]=crew');
            return { name: 'Show', type: 'Scripted', _embedded: { crew: [
                { type: 'Director', person: { name: 'A' } },
                { type: 'Director', person: { name: 'A' } },
                { type: 'Writer', person: { name: 'B' } },
            ] } };
        }, '1', '', 'tv');
        expect(details?.director).toBe('A');
    });

    it('keeps the numeric community rating', async () => {
        const details = await getTvmazeDetails(async () => ({ name: 'Show', type: 'Scripted', rating: { average: 8.4 } }), '1', '', 'tv');
        expect(details?.rating).toBe('8.4');
    });

    it('pages through search results and shows the premiere date', async () => {
        const fetchJson: JsonFetcher = async () => Array.from({ length: 5 }, (_, index) => ({
            show: { id: index + 1, name: `Show ${index + 1}`, type: 'Scripted', premiered: '2019-07-26' },
        }));

        const first = await searchTvmaze(fetchJson, 'show', '', { kind: 'tv', page: 1, pageSize: 2 });
        const last = await searchTvmaze(fetchJson, 'show', '', { kind: 'tv', page: 3, pageSize: 2 });

        expect(first.map((item) => item.id)).toEqual(['1', '2']);
        expect(first[0]).toMatchObject({ released: '2019-07-26' });
        expect((first as typeof first & { hasNext?: boolean }).hasNext).toBe(true);
        expect(last.map((item) => item.id)).toEqual(['5']);
        expect((last as typeof last & { hasNext?: boolean }).hasNext).toBe(false);
    });

    it('counts missing season episode totals from the episode list', async () => {
        const urls: string[] = [];
        const details = await getTvmazeDetails(async (url) => {
            urls.push(url);
            if (url.endsWith('/episodes')) {
                return [
                    { season: 1, number: 1 }, { season: 1, number: 2 },
                    { season: 2, number: 1 }, { season: 2, number: 2 }, { season: 2, number: 3 },
                    { season: 2, number: null },
                ];
            }
            return { name: 'Show', type: 'Scripted', _embedded: { seasons: [
                { id: 11, number: 1, episodeOrder: 8 },
                { id: 12, number: 2, episodeOrder: null },
            ] } };
        }, '1', '', 'tv');

        expect(urls[1]).toBe('https://api.tvmaze.com/shows/1/episodes');
        expect(details?.parts?.map((part) => part.episodeTotal)).toEqual([8, 3]);
        expect(details?.episodeTotal).toBe('11');
    });

    it('skips the episode list when every season has a total', async () => {
        const urls: string[] = [];
        await getTvmazeDetails(async (url) => {
            urls.push(url);
            return { name: 'Show', type: 'Scripted', _embedded: { seasons: [{ id: 11, number: 1, episodeOrder: 8 }] } };
        }, '1', '', 'tv');
        expect(urls).toHaveLength(1);
    });

    it('does not return scripted shows when searching movies', async () => {
        const fetchJson: JsonFetcher = async () => [
            {
                show: {
                    id: 1,
                    name: 'The Boys',
                    type: 'Scripted',
                    premiered: '2019-07-26',
                    image: { medium: 'poster.jpg' },
                },
            },
            {
                show: {
                    id: 2,
                    name: 'Movie Result',
                    type: 'Movie',
                    premiered: '2020-01-01',
                    image: { medium: 'movie.jpg' },
                },
            },
        ];

        const results = await searchTvmaze(fetchJson, 'boys', '', { kind: 'movies' });

        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            id: '2',
            title: 'Movie Result',
            format: 'Movie / TVmaze',
        });
    });

    it('keeps scripted shows when searching series', async () => {
        const fetchJson: JsonFetcher = async () => [
            {
                show: {
                    id: 1,
                    name: 'The Boys',
                    type: 'Scripted',
                    premiered: '2019-07-26',
                    image: { medium: 'poster.jpg' },
                },
            },
        ];

        const results = await searchTvmaze(fetchJson, 'boys', '', { kind: 'tv' });

        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            id: '1',
            title: 'The Boys',
            format: 'Scripted',
        });
    });

    it('rejects scripted show details for movie imports', async () => {
        const fetchJson: JsonFetcher = async () => ({
            id: 1,
            name: 'The Boys',
            type: 'Scripted',
            premiered: '2019-07-26',
            image: { medium: 'poster.jpg' },
            _embedded: { seasons: [] },
        });

        const details = await getTvmazeDetails(fetchJson, '1', '', 'movies');

        expect(details).toBeNull();
    });
});
