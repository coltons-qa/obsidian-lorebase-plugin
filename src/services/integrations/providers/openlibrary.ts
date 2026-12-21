import type { BookDetails, SearchResult } from '../types';
import { asObject, getArray, getObject, getString, mapStringList, stripHtml, type JsonFetcher } from './common';

const ORIGIN = 'https://openlibrary.org';
const SUMMARY_TTL_MS = 5 * 60_000;
const MAX_SUMMARIES = 200;

interface OpenLibraryOptions {
    page?: number;
    pageSize?: number;
}

/** What a search result already told us, kept briefly in case the details request fails. */
interface BookSummary {
    title: string;
    authors: string[];
    year: string;
    image: string;
    expiresAt: number;
}

const summaries = new WeakMap<JsonFetcher, Map<string, BookSummary>>();

/**
 * Open Library IDs end in W for a work (the book in general) or M for one
 * edition. Anything else is rejected so it never ends up in a request URL.
 */
export function normalizeOpenLibraryId(value: string): string | null {
    return /^OL[1-9]\d*[WM]$/i.test(value) ? value.toUpperCase() : null;
}

function coverUrl(value: unknown): string {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0
        ? `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`
        : '';
}

/** Keeps an ISO date (full, year-month or year) as is; otherwise pulls out the year. */
function parseDate(value: string): string {
    const iso = value.match(/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/)?.[0];
    return iso ?? value.match(/\b(?:1[0-9]{3}|20[0-9]{2})\b/)?.[0] ?? '';
}

function withHasNext<T>(items: T[], hasNext: boolean): T[] {
    Object.defineProperty(items, 'hasNext', {
        value: hasNext,
        enumerable: false,
        configurable: true,
    });
    return items;
}

export async function searchOpenLibrary(
    fetchJson: JsonFetcher,
    query: string,
    options: OpenLibraryOptions = {}
): Promise<SearchResult[]> {
    if (!query.trim()) return [];
    const page = Math.max(1, Math.trunc(options.page || 1));
    const limit = Math.max(1, Math.min(50, Math.trunc(options.pageSize || 10)));
    const url = new URL('/search.json', ORIGIN);
    url.searchParams.set('q', query.trim());
    url.searchParams.set('page', String(page));
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('fields', 'key,title,author_name,cover_i,first_publish_year');

    const root = asObject(await fetchJson(url.toString(), { Accept: 'application/json' }));
    if (!root || !Array.isArray(root.docs)) throw new Error('Open Library search unavailable');

    const cache = summaries.get(fetchJson) ?? new Map<string, BookSummary>();
    summaries.set(fetchJson, cache);
    const results: SearchResult[] = [];
    for (const raw of root.docs) {
        const row = asObject(raw);
        const id = normalizeOpenLibraryId(getString(row, 'key').replace(/^\/works\//, ''));
        const title = getString(row, 'title').trim();
        if (!id || !title) continue;
        const authors = mapStringList(getArray(row, 'author_name'), (value) => value);
        const year = parseDate(getString(row, 'first_publish_year'));
        const image = coverUrl(row?.cover_i);
        if (cache.size >= MAX_SUMMARIES) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
        }
        cache.set(id, { title, authors, year, image, expiresAt: Date.now() + SUMMARY_TTL_MS });
        results.push({
            id,
            title,
            subtitle: authors.join(', '),
            year,
            released: year,
            image,
            provider: 'openlibrary',
            format: 'Book / Open Library',
        });
    }

    const total = Number(root.numFound ?? root.num_found);
    return withHasNext(results, Number.isFinite(total) ? page * limit < total : root.docs.length === limit);
}

export async function getOpenLibraryDetails(fetchJson: JsonFetcher, rawId: string): Promise<BookDetails | null> {
    const id = normalizeOpenLibraryId(rawId);
    if (!id) return null;
    const isEdition = id.endsWith('M');
    const path = `/${isEdition ? 'books' : 'works'}/${id}`;
    const summary = summaries.get(fetchJson)?.get(id);
    const cached = summary && summary.expiresAt > Date.now() ? summary : undefined;

    let row: Record<string, unknown> | null;
    try {
        row = asObject(await fetchJson(`${ORIGIN}${path}.json`, { Accept: 'application/json' }));
    } catch (error) {
        const status = Number(asObject(error)?.status);
        // If Open Library is briefly down, a book just picked from search can
        // still be added from the search data. A missing or invalid book, or
        // an old search result, is not hidden this way.
        if (!cached || (status >= 400 && status < 500 && status !== 429)) throw error;
        row = { title: cached.title };
    }
    if (!row || !getString(row, 'title').trim()) return null;

    const authors = cached?.authors.length ? [...cached.authors] : [];
    if (!authors.length) {
        const keys = [...new Set(getArray(row, 'authors').map((raw) => {
            const item = asObject(raw);
            return getString(getObject(item, 'author') ?? item, 'key');
        }).filter((key) => /^\/authors\/OL[1-9]\d*A$/.test(key)))].slice(0, 5);
        for (const key of keys) {
            try {
                const author = asObject(await fetchJson(`${ORIGIN}${key}.json`, { Accept: 'application/json' }));
                const name = getString(author, 'name').trim();
                if (name) authors.push(name);
            } catch {
                // Author names are optional; the book can still be added without them.
            }
        }
    }

    const published = parseDate(getString(row, isEdition ? 'publish_date' : 'first_publish_date')) || cached?.year || '';
    const description = typeof row.description === 'string'
        ? row.description
        : getString(asObject(row.description), 'value');
    const poster = getArray(row, 'covers').map(coverUrl).find(Boolean) || cached?.image || '';

    return {
        kind: 'book',
        name: getString(row, 'title').trim(),
        description: stripHtml(description),
        poster,
        authors,
        // A work isn't one particular edition, so its publisher and page count
        // stay blank rather than being borrowed from a random edition.
        publisher: isEdition ? mapStringList(getArray(row, 'publishers'), (value) => value).join(', ') : '',
        genres: mapStringList(getArray(row, 'subjects'), (value) => typeof value === 'string' ? value : '').slice(0, 12),
        year: published.slice(0, 4),
        released: published,
        pages: isEdition && Number(row.number_of_pages) > 0 ? String(row.number_of_pages) : '',
        url: `${ORIGIN}${path}`,
    };
}
