import { describe, expect, it, vi } from 'vitest';
import { getOpenLibraryDetails, searchOpenLibrary } from '../src/services/integrations/providers/openlibrary';
import { IntegrationService } from '../src/services/IntegrationService';
import { DEFAULT_SETTINGS } from '../src/constants';
import { createMockApp } from './helpers/testHelpers';
import type { JsonFetcher } from '../src/services/integrations/providers/common';
import type { MediaKind, ProviderId, SearchResult } from '../src/services/integrations/types';

describe('Open Library book source', () => {
    it('searches without credentials, keeps Unicode, pages and skips invalid IDs', async () => {
        const fetch = vi.fn<JsonFetcher>().mockResolvedValue({ numFound: 30, docs: [
            { key: '/works/OL123W', title: 'Дюна', author_name: ['Frank Herbert'], first_publish_year: 1965, cover_i: 123 },
            { key: '/authors/OL4A', title: 'Wrong kind' },
            { key: '/works/OL5W' },
        ] });
        const result = await searchOpenLibrary(fetch, 'Дюна & Herbert', { page: 2, pageSize: 10 });
        const url = new URL(fetch.mock.calls[0][0]);
        expect(url.origin).toBe('https://openlibrary.org');
        expect(url.searchParams.get('q')).toBe('Дюна & Herbert');
        expect(url.searchParams.get('page')).toBe('2');
        expect(url.searchParams.has('key')).toBe(false);
        expect(result).toEqual([expect.objectContaining({
            id: 'OL123W',
            provider: 'openlibrary',
            title: 'Дюна',
            year: '1965',
            released: '1965',
            subtitle: 'Frank Herbert',
            image: 'https://covers.openlibrary.org/b/id/123-L.jpg?default=false',
        })]);
        expect((result as SearchResult[] & { hasNext?: boolean }).hasNext).toBe(true);
    });

    it('leaves page count and publisher blank for a work instead of borrowing them from an edition', async () => {
        const fetch = vi.fn<JsonFetcher>()
            .mockResolvedValueOnce({ numFound: 1, docs: [{ key: '/works/OL1W', title: 'Book', author_name: ['Author'], first_publish_year: 2020, cover_i: 5 }] })
            .mockResolvedValueOnce({ title: 'Book', description: { value: '<p>Description</p>' }, subjects: ['Fantasy'] });
        await searchOpenLibrary(fetch, 'Book');
        expect(await getOpenLibraryDetails(fetch, 'OL1W')).toMatchObject({
            name: 'Book',
            authors: ['Author'],
            description: 'Description',
            year: '2020',
            pages: '',
            publisher: '',
            genres: ['Fantasy'],
        });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('imports an edition with its pages, publisher and year-only publication date', async () => {
        const fetch = vi.fn<JsonFetcher>()
            .mockResolvedValueOnce({ title: 'Edition', publish_date: '2023', number_of_pages: 352, publishers: ['Publisher'], covers: [40], authors: [{ key: '/authors/OL9A' }] })
            .mockResolvedValueOnce({ name: 'Author' });
        expect(await getOpenLibraryDetails(fetch, 'ol2m')).toMatchObject({
            name: 'Edition',
            authors: ['Author'],
            pages: '352',
            publisher: 'Publisher',
            year: '2023',
            released: '2023',
            url: 'https://openlibrary.org/books/OL2M',
        });
        expect(fetch.mock.calls[0][0]).toBe('https://openlibrary.org/books/OL2M.json');
    });

    it('keeps the book when the author lookup fails and never fetches outside author URLs', async () => {
        const fetch = vi.fn<JsonFetcher>()
            .mockResolvedValueOnce({ title: 'Book', authors: [{ author: { key: '/authors/OL9A' } }, { author: { key: 'https://example.com/private' } }] })
            .mockRejectedValueOnce(new Error('offline'));
        expect(await getOpenLibraryDetails(fetch, 'OL1W')).toMatchObject({ name: 'Book', authors: [] });
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(await getOpenLibraryDetails(fetch, '../bad')).toBeNull();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('adds a just-picked book from its search data when details return 503', async () => {
        const fetch = vi.fn<JsonFetcher>()
            .mockResolvedValueOnce({ numFound: 1, docs: [{ key: '/works/OL1W', title: 'Dune', author_name: ['Frank Herbert'], first_publish_year: 1965, cover_i: 5 }] })
            .mockRejectedValueOnce(Object.assign(new Error('unavailable'), { status: 503 }));
        await searchOpenLibrary(fetch, 'Dune');
        expect(await getOpenLibraryDetails(fetch, 'OL1W')).toMatchObject({
            name: 'Dune',
            authors: ['Frank Herbert'],
            year: '1965',
            pages: '',
            description: '',
            url: 'https://openlibrary.org/works/OL1W',
        });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('does not hide a missing book or reuse an expired search result after an outage', async () => {
        const fetch = vi.fn<JsonFetcher>()
            .mockResolvedValueOnce({ numFound: 1, docs: [{ key: '/works/OL1W', title: 'Book' }] })
            .mockRejectedValueOnce(Object.assign(new Error('not found'), { status: 404 }));
        await searchOpenLibrary(fetch, 'Book');
        await expect(getOpenLibraryDetails(fetch, 'OL1W')).rejects.toThrow('not found');
        const time = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 60_000);
        fetch.mockRejectedValueOnce(Object.assign(new Error('unavailable'), { status: 503 }));
        try {
            await expect(getOpenLibraryDetails(fetch, 'OL1W')).rejects.toThrow('unavailable');
        } finally {
            time.mockRestore();
        }
    });

    it('tells no results apart from a broken or failed search', async () => {
        const fetch = vi.fn<JsonFetcher>()
            .mockResolvedValueOnce({ numFound: 0, docs: [] })
            .mockResolvedValueOnce({ error: 'unavailable' });
        const empty = await searchOpenLibrary(fetch, 'absent');
        expect(empty).toEqual([]);
        expect((empty as SearchResult[] & { hasNext?: boolean }).hasNext).toBe(false);
        await expect(searchOpenLibrary(fetch, 'retry')).rejects.toThrow('unavailable');
        expect(await searchOpenLibrary(fetch, '   ')).toEqual([]);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('is offered for books with no key, and routes search and details', async () => {
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.integrations!.enabled = true;
        settings.integrations!.providers.hardcover.apiKey = '';
        settings.integrations!.providers.googlebooks.apiKey = '';
        const app = createMockApp({});
        const service = new IntegrationService(app, () => settings);
        const internal = service as unknown as {
            jsonFetcher: JsonFetcher;
            getProviderOptions(kind: MediaKind): Array<{ id: ProviderId }>;
            search(provider: ProviderId, query: string, apiKey: string, clientSecret?: string, options?: object, kind?: 'books'): Promise<SearchResult[]>;
            fetchDetails(provider: ProviderId, id: string, apiKey: string, clientSecret?: string, kind?: 'books'): Promise<unknown>;
        };
        internal.jsonFetcher = vi.fn<JsonFetcher>().mockImplementation(async (url) => url.includes('search.json')
            ? { numFound: 1, docs: [{ key: '/works/OL1W', title: 'Book', author_name: ['Author'] }] }
            : { title: 'Book' });

        expect(internal.getProviderOptions('books').map((option) => option.id)).toEqual(['openlibrary']);
        expect(await internal.search('openlibrary', 'Book', '', '', {}, 'books'))
            .toEqual([expect.objectContaining({ provider: 'openlibrary', id: 'OL1W' })]);
        expect(await internal.fetchDetails('openlibrary', 'OL1W', '', '', 'books')).toMatchObject({ kind: 'book', name: 'Book' });
    });
});
