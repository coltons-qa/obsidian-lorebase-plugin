import { afterEach, describe, expect, it } from 'vitest';
import { __setRequestUrlMock } from './mocks/obsidian';
import { getAniListMangaDetails, searchAniListManga } from '../src/services/integrations/providers/anilist';
import type { JsonFetcher } from '../src/services/integrations/providers/common';
import { getGoogleBooksDetails, searchGoogleBooks } from '../src/services/integrations/providers/googlebooks';
import { getHardcoverBookDetails, searchHardcoverBooks } from '../src/services/integrations/providers/hardcover';
import {
    getMangaUpdatesDetails,
    resetMangaUpdatesCachesForTests,
    searchMangaUpdates,
} from '../src/services/integrations/providers/mangaupdates';
import { getMangaDexDetails, searchMangaDex } from '../src/services/integrations/providers/mangadex';
import { getShikimoriMangaDetails, searchShikimoriManga } from '../src/services/integrations/providers/shikimori';

describe('reading providers', () => {
    afterEach(() => {
        __setRequestUrlMock(null);
        resetMangaUpdatesCachesForTests();
    });

    it('maps Hardcover search and GraphQL book details', async () => {
        const fetchJson: JsonFetcher = async (_url, headers, _method, body) => {
            expect(headers?.Authorization).toBe('Bearer token-1');
            const payload = JSON.parse(String(body));
            if (payload.variables.query) {
                return {
                    data: {
                        search: {
                            results: [
                                {
                                    document: {
                                        id: 42,
                                        title: 'The Way of Kings',
                                        release_date: '2010-08-31',
                                        image: { url: 'https://img.example/wok.jpg' },
                                        cached_contributors: [{ name: 'Brandon Sanderson' }],
                                    },
                                },
                            ],
                        },
                    },
                };
            }
            return {
                data: {
                    books_by_pk: {
                        id: 42,
                        title: 'The Way of Kings',
                        description: '<p>Epic fantasy.</p>',
                        pages: 1007,
                        release_date: '2010-08-31',
                        slug: 'the-way-of-kings',
                        cached_contributors: [{ name: 'Brandon Sanderson' }],
                        cached_tags: { Genre: [{ tag: 'Fantasy' }] },
                        image: { url: 'https://img.example/wok.jpg' },
                        default_physical_edition: {
                            pages: 1007,
                            release_date: '2010-08-31',
                            publisher: { name: 'Tor Books' },
                            image: { url: 'https://img.example/wok-edition.jpg' },
                        },
                        contributions: [],
                        cached_featured_series: {
                            series: { name: 'The Stormlight Archive' },
                            position: 1.0,
                        },
                    },
                },
            };
        };

        const results = await searchHardcoverBooks(fetchJson, 'way of kings', 'token-1');
        const details = await getHardcoverBookDetails(fetchJson, results[0].id, 'token-1');

        expect(results[0]).toMatchObject({
            id: '42',
            title: 'The Way of Kings',
            provider: 'hardcover',
            year: '2010',
            released: '2010-08-31',
        });
        expect(details).toMatchObject({
            kind: 'book',
            name: 'The Way of Kings',
            authors: ['Brandon Sanderson'],
            publisher: 'Tor Books',
            pages: '1007',
            year: '2010',
            description: 'Epic fantasy.',
            url: 'https://hardcover.app/books/the-way-of-kings',
            bookSeries: 'The Stormlight Archive',
            seriesPosition: 1,
        });
        expect(details?.poster).toBe('https://img.example/wok-edition.jpg');
    });

    it('returns undefined bookSeries when Hardcover has no series data', async () => {
        const fetchJson: JsonFetcher = async () => {
            return {
                data: {
                    books_by_pk: {
                        id: 99,
                        title: 'Standalone Novel',
                        description: 'A book without a series.',
                        pages: 300,
                        release_date: '2020-01-01',
                        slug: 'standalone-novel',
                        cached_contributors: [{ name: 'Some Author' }],
                        cached_tags: {},
                        image: { url: 'https://img.example/standalone.jpg' },
                        default_physical_edition: null,
                        contributions: [],
                        cached_featured_series: {},
                    },
                },
            };
        };

        const details = await getHardcoverBookDetails(fetchJson, '99', 'token-1');
        expect(details).not.toBeNull();
        expect(details?.bookSeries).toBeUndefined();
        expect(details?.seriesPosition).toBeNull();
    });

    it('uses the most popular edition when Hardcover has no default physical edition', async () => {
        const queries: string[] = [];
        const fetchJson: JsonFetcher = async (_url, _headers, _method, body) => {
            const payload = JSON.parse(String(body));
            queries.push(payload.query);
            if (payload.query.includes('editions(')) {
                expect(payload.variables).toEqual({ id: 7 });
                return {
                    data: {
                        editions: [{
                            pages: 412,
                            release_date: '1999-05-01',
                            publisher: { name: 'Fallback Press' },
                            image: { url: 'https://img.example/fallback.jpg' },
                        }],
                    },
                };
            }
            return {
                data: {
                    books_by_pk: {
                        id: 7,
                        title: 'Edition-less Book',
                        release_date: '1998-01-01',
                        slug: 'edition-less-book',
                        cached_contributors: [],
                        default_physical_edition: null,
                    },
                },
            };
        };

        const details = await getHardcoverBookDetails(fetchJson, '7', 'token-1');
        expect(queries).toHaveLength(2);
        expect(details).toMatchObject({
            publisher: 'Fallback Press',
            pages: '412',
            released: '1999-05-01',
            poster: 'https://img.example/fallback.jpg',
        });
    });

    it('still returns the Hardcover book when the fallback edition request fails', async () => {
        const fetchJson: JsonFetcher = async (_url, _headers, _method, body) => {
            if (String(body).includes('editions(')) throw new Error('offline');
            return { data: { books_by_pk: { id: 7, title: 'Book', pages: 200, release_date: '2001-02-03' } } };
        };

        await expect(getHardcoverBookDetails(fetchJson, '7', 'token-1')).resolves.toMatchObject({
            name: 'Book',
            pages: '200',
            released: '2001-02-03',
            publisher: '',
        });
    });

    it.each([
        'token-1',
        'Bearer token-1',
        'bearer   token-1',
        'Authorization: Bearer token-1',
        '  authorization:token-1  ',
    ])('sends a clean Hardcover bearer token when the key is pasted as %j', async (apiKey) => {
        const fetchJson: JsonFetcher = async (_url, headers) => {
            expect(headers?.Authorization).toBe('Bearer token-1');
            expect(headers?.['User-Agent']).toContain('Lorebase');
            return { data: { search: { results: [] } } };
        };

        await searchHardcoverBooks(fetchJson, 'dune', apiKey);
    });

    it('does not call Google Books without an API key', async () => {
        const fetchJson: JsonFetcher = async () => {
            throw new Error('Google Books should not be requested without an API key');
        };

        await expect(searchGoogleBooks(fetchJson, 'dune')).resolves.toEqual([]);
        await expect(getGoogleBooksDetails(fetchJson, 'gb-1')).resolves.toBeNull();
    });

    it('maps Google Books search and details with API key', async () => {
        const fetchJson: JsonFetcher = async (url) => {
            expect(url).toContain('key=test-key');
            if (url.includes('/volumes?')) {
                return {
                    totalItems: 1,
                    items: [
                        {
                            id: 'gb-1',
                            volumeInfo: {
                                title: 'Dune',
                                authors: ['Frank Herbert'],
                                publishedDate: '1965-08-01',
                                imageLinks: { thumbnail: 'http://books.example/dune.jpg' },
                            },
                        },
                    ],
                };
            }
            return {
                id: 'gb-1',
                volumeInfo: {
                    title: 'Dune',
                    authors: ['Frank Herbert'],
                    publisher: 'Chilton Books',
                    publishedDate: '1965-08-01',
                    pageCount: 412,
                    averageRating: 4.5,
                    categories: ['Science Fiction'],
                    description: '<p>Desert planet.</p>',
                    canonicalVolumeLink: 'https://books.google.com/dune',
                    imageLinks: { large: 'http://books.example/dune-large.jpg', thumbnail: 'http://books.example/dune-thumb.jpg' },
                },
            };
        };

        const results = await searchGoogleBooks(fetchJson, 'dune', 'test-key');
        const details = await getGoogleBooksDetails(fetchJson, results[0].id, 'test-key');

        expect(results[0]).toMatchObject({ id: 'gb-1', title: 'Dune', provider: 'googlebooks', year: '1965', released: '1965-08-01' });
        expect(results[0].image).toBe('https://books.example/dune.jpg');
        expect(details).toMatchObject({
            kind: 'book',
            name: 'Dune',
            publisher: 'Chilton Books',
            pages: '412',
            rating: '4.5',
            description: 'Desert planet.',
        });
        expect(details?.poster).toBe('https://books.example/dune-large.jpg');
    });

    it('surfaces Google Books API errors', async () => {
        const fetchJson: JsonFetcher = async () => ({
            error: { message: 'API key not valid' },
        });

        await expect(searchGoogleBooks(fetchJson, 'dune', 'bad-key')).rejects.toThrow('API key not valid');
    });

    it('maps AniList manga search and volume parts', async () => {
        const fetchJson: JsonFetcher = async (_url, _headers, _method, body) => {
            const payload = JSON.parse(String(body));
            if (payload.variables.search) {
                return {
                    data: {
                        Page: {
                            pageInfo: { hasNextPage: false },
                            media: [
                                {
                                    id: 30013,
                                    title: { userPreferred: 'Berserk' },
                                    startDate: { year: 1989 },
                                    format: 'MANGA',
                                    coverImage: { large: 'https://img.example/berserk.jpg' },
                                },
                            ],
                        },
                    },
                };
            }
            return {
                data: {
                    Media: {
                        id: 30013,
                        title: { userPreferred: 'Berserk' },
                        description: '<b>Dark fantasy.</b>',
                        genres: ['Action', 'Drama'],
                        chapters: 364,
                        volumes: 41,
                        startDate: { year: 1989 },
                        averageScore: 91,
                        siteUrl: 'https://anilist.co/manga/30013',
                        coverImage: { extraLarge: 'https://img.example/berserk-xl.jpg' },
                    },
                },
            };
        };

        const results = await searchAniListManga(fetchJson, 'berserk');
        const details = await getAniListMangaDetails(fetchJson, results[0].id);

        expect(results[0]).toMatchObject({ id: '30013', title: 'Berserk', provider: 'anilist' });
        expect(details).toMatchObject({
            kind: 'manga',
            name: 'Berserk',
            chapters: '364',
            volumes: '41',
            rating: '9.1',
        });
        expect(details?.parts).toHaveLength(41);
        expect(details?.parts?.[0]).toMatchObject({ volumeNumber: 1, chapterTotal: 9 });
    });

    it('maps Shikimori manga search and details', async () => {
        const fetchJson: JsonFetcher = async (url) => {
            if (url.includes('/api/mangas?')) {
                return [
                    {
                        id: 1,
                        name: 'Berserk',
                        russian: 'Berserk',
                        kind: 'manga',
                        score: '8.9',
                        aired_on: '1989-08-25',
                        image: { original: '/system/mangas/original/1.jpg' },
                    },
                ];
            }
            return {
                id: 1,
                name: 'Berserk',
                russian: 'Berserk',
                description: '<p>Dark fantasy.</p>',
                score: '8.9',
                chapters: 364,
                volumes: 41,
                aired_on: '1989-08-25',
                image: { original: '/system/mangas/original/1.jpg' },
                genres: [{ name: 'Action', russian: 'Action' }],
            };
        };

        const results = await searchShikimoriManga(fetchJson, 'berserk');
        const details = await getShikimoriMangaDetails(fetchJson, results[0].id);

        expect(results[0]).toMatchObject({ id: '1', title: 'Berserk', provider: 'shikimori' });
        expect(results[0].image).toBe('https://shikimori.net/system/mangas/original/1.jpg');
        expect(details).toMatchObject({
            kind: 'manga',
            name: 'Berserk',
            chapters: '364',
            volumes: '41',
            rating: '8.9',
        });
        expect(details?.parts).toHaveLength(41);
    });

    it('maps MangaUpdates manga search and details', async () => {
        const calls: Array<{ url: string; method?: string; body?: string }> = [];
        const fetchJson: JsonFetcher = async (url, _headers, method, body) => {
            calls.push({ url, method, body });
            if (url.endsWith('/series/search')) {
                return {
                    total_hits: 1,
                    page: 1,
                    per_page: 25,
                    results: [{
                        record: {
                            series_id: 512,
                            title: 'Berserk',
                            type: 'Manga',
                            year: '1989',
                            image: { url: { original: 'https://cdn.example/berserk.jpg' } },
                        },
                        hit_title: 'Berserk',
                    }],
                };
            }
            return {
                series_id: 512,
                title: 'Berserk',
                description: 'Dark fantasy.',
                type: 'Manga',
                year: '1989',
                latest_chapter: 386,
                status: '43 Volumes (Ongoing)',
                bayesian_rating: 8.98,
                rating_votes: 3722,
                url: 'https://www.mangaupdates.com/series/512/berserk',
                image: { url: { original: 'https://cdn.example/berserk.jpg' } },
                authors: [
                    { name: 'Miura Kentarou', type: 'Author' },
                    { name: 'Miura Kentarou', type: 'Artist' },
                ],
                genres: [{ genre: 'Action' }, { genre: 'Adult' }, { genre: 'Seinen' }],
            };
        };

        const results = await searchMangaUpdates(fetchJson, 'berserk');
        const details = await getMangaUpdatesDetails(fetchJson, results[0].id);

        expect(calls[0]).toMatchObject({
            url: 'https://api.mangaupdates.com/v1/series/search',
            method: 'POST',
        });
        expect(JSON.parse(calls[0].body ?? '{}')).toMatchObject({ search: 'berserk', page: 1, perpage: 25 });
        expect(results[0]).toMatchObject({ id: '512', title: 'Berserk', provider: 'mangaupdates' });
        expect(details).toMatchObject({
            kind: 'manga',
            name: 'Berserk',
            authors: ['Miura Kentarou'],
            artists: ['Miura Kentarou'],
            chapters: '386',
            volumes: '43',
            rating: '8.98',
            communityVotes: '3722',
        });
        expect(details?.genres).toEqual(['Action', 'Adult', 'Seinen']);
        expect(details?.parts).toHaveLength(43);
    });

    it('maps MangaUpdates numeric search through the series endpoint', async () => {
        const calls: string[] = [];
        const results = await searchMangaUpdates(async (url) => {
            calls.push(url);
            return {
                series_id: 512,
                title: 'Berserk',
                year: '1989',
                status: '43 Volumes (Ongoing)',
                image: { url: { original: 'https://cdn.example/berserk.jpg' } },
                authors: [{ name: 'Miura Kentarou', type: 'Author' }],
            };
        }, '512');

        expect(calls).toEqual(['https://api.mangaupdates.com/v1/series/512']);
        expect(results[0]).toMatchObject({
            id: '512',
            title: 'Berserk',
            provider: 'mangaupdates',
            image: 'https://cdn.example/berserk.jpg',
            year: '1989',
        });
    });

    it('caches MangaUpdates search and title details', async () => {
        let searchCalls = 0;
        let detailCalls = 0;
        const fetchJson: JsonFetcher = async (url) => {
            if (url.endsWith('/series/search')) {
                searchCalls++;
                return { total_hits: 0, results: [] };
            }
            detailCalls++;
            return {
                series_id: 512,
                title: 'Berserk',
                status: '43 Volumes (Ongoing)',
            };
        };

        await searchMangaUpdates(fetchJson, 'berserk');
        await searchMangaUpdates(fetchJson, 'BERSERK');
        await getMangaUpdatesDetails(fetchJson, '512');
        await getMangaUpdatesDetails(fetchJson, '512');

        expect(searchCalls).toBe(1);
        expect(detailCalls).toBe(1);
    });

    it('maps MangaDex covers and aggregate volumes', async () => {
        const fetchJson: JsonFetcher = async (url) => {
            if (url.includes('/manga?')) {
                return {
                    total: 1,
                    offset: 0,
                    limit: 10,
                    data: [
                        {
                            id: 'md-1',
                            attributes: { title: { en: 'Akame ga Kill!' }, year: 2010, status: 'completed' },
                            relationships: [{ type: 'cover_art', attributes: { fileName: 'cover.jpg' } }],
                        },
                    ],
                };
            }
            if (url.includes('/aggregate')) {
                return {
                    volumes: {
                        '1': { chapters: { '1': {}, '2': {} } },
                        '2': { chapters: { '3': {} } },
                    },
                };
            }
            return {
                data: {
                    id: 'md-1',
                    attributes: {
                        title: { en: 'Akame ga Kill!' },
                        description: { en: '<p>Assassins.</p>' },
                        year: 2010,
                        tags: [{ attributes: { name: { en: 'Action' } } }],
                    },
                    relationships: [
                        { type: 'cover_art', attributes: { fileName: 'cover.jpg' } },
                        { type: 'author', attributes: { name: 'Takahiro' } },
                        { type: 'artist', attributes: { name: 'Tetsuya Tashiro' } },
                    ],
                },
            };
        };

        const results = await searchMangaDex(fetchJson, 'akame');
        const details = await getMangaDexDetails(fetchJson, results[0].id);

        expect(results[0]).toMatchObject({ id: 'md-1', title: 'Akame ga Kill!', provider: 'mangadex' });
        expect(results[0].image).toBe('https://uploads.mangadex.org/covers/md-1/cover.jpg.512.jpg');
        expect(details).toMatchObject({
            kind: 'manga',
            name: 'Akame ga Kill!',
            authors: ['Takahiro'],
            artists: ['Tetsuya Tashiro'],
            chapters: '3',
            volumes: '2',
        });
        expect(details?.parts).toEqual([
            { id: 'volume-1', kind: 'volume', title: 'Volume 1', volumeNumber: 1, chapterCurrent: 0, chapterTotal: 2, status: 'planned' },
            { id: 'volume-2', kind: 'volume', title: 'Volume 2', volumeNumber: 2, chapterCurrent: 0, chapterTotal: 1, status: 'planned' },
        ]);
    });

    it('fetches MangaDex cover when manga relationships do not include cover attributes', async () => {
        const fetchJson: JsonFetcher = async (url) => {
            if (url.includes('/manga?')) {
                return {
                    total: 1,
                    offset: 0,
                    limit: 10,
                    data: [
                        {
                            id: 'md-2',
                            attributes: { title: { en: 'No Cover Inline' }, year: 2020, status: 'ongoing' },
                            relationships: [{ type: 'cover_art', id: 'cover-1' }],
                        },
                    ],
                };
            }
            if (url.includes('/cover?')) {
                return {
                    data: [
                        { type: 'cover_art', attributes: { locale: 'en', fileName: 'fallback.jpg' } },
                    ],
                };
            }
            return { volumes: {} };
        };

        const results = await searchMangaDex(fetchJson, 'no cover');

        expect(results[0]).toMatchObject({
            id: 'md-2',
            image: 'https://uploads.mangadex.org/covers/md-2/fallback.jpg.512.jpg',
        });
    });
});
