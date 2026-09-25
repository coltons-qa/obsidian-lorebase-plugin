import { describe, expect, it } from 'vitest';
import { filterRefreshValues } from '../src/fields/registry';

/**
 * A refresh used to merge every value the provider returned, so fields left unticked in
 * the template (e.g. TV release date and runtime) came back on every resync. Refresh now
 * follows the template: a field is updated when it is ticked or already in the note.
 */
describe('filterRefreshValues', () => {
    // As TMDB sends a TV show through getMediaEnrichment.
    const tvRefresh = (): Record<string, unknown> => ({
        integration_provider: 'tmdb',
        integration_id: '204358',
        name: 'Strange Planet',
        poster: 'https://cdn.example/p.jpg',
        plot: 'Aliens.',
        genres: ['Animation'],
        year: 2023,
        released: '2023-08-08',
        runtime: '25 min',
        director: 'Dan Harmon, Nathan W. Pyle',
        actors: 'Tunde Adebimpe',
        seasons: 1,
        episode_total: 10,
        networks: ['Apple TV+'],
        rating: 6.1,
        url: 'https://www.themoviedb.org/tv/204358',
        tv_parts: [{ id: 'season-1' }],
        showStatus: 'Canceled',
        communityRating: 61,
    });
    // Colton's TV selection: no released, runtime or director.
    const tvFields = ['type', 'name', 'poster', 'posterHorizontal', 'plot', 'genres', 'year', 'actors', 'seasons',
        'episodeCurrent', 'episodeTotal', 'tvParts', 'rating', 'communityRating', 'communityVotes',
        'communityRatingProvider', 'status', 'favorite', 'integrationSource', 'url'];

    it('drops fields that are unticked and absent from the note', () => {
        const kept = filterRefreshValues('tv', tvRefresh(), tvFields, { title: 'Strange Planet' });
        expect(kept).not.toHaveProperty('released');
        expect(kept).not.toHaveProperty('runtime');
        expect(kept).not.toHaveProperty('director');
        expect(kept).toMatchObject({ name: 'Strange Planet', actors: 'Tunde Adebimpe', tv_parts: [{ id: 'season-1' }] });
    });

    it('keeps refreshing an unticked field the note already has', () => {
        const kept = filterRefreshValues('tv', tvRefresh(), tvFields, { author: ['Dan Harmon'] });
        expect(kept.director).toBe('Dan Harmon, Nathan W. Pyle');
    });

    it('always refreshes show status and the integration source, and never networks', () => {
        const kept = filterRefreshValues('tv', tvRefresh(), [], { networks: ['Apple TV+'] });
        expect(kept).toMatchObject({ showStatus: 'Canceled', integration_provider: 'tmdb', integration_id: '204358' });
        expect(kept).not.toHaveProperty('networks');
    });

    it('always refreshes the Steam app id and DLC for games', () => {
        const kept = filterRefreshValues('games', { steamAppId: '1145360', dlc: [{ id: '1' }], platforms: ['PC'] }, ['name'], {});
        expect(kept).toMatchObject({ steamAppId: '1145360', dlc: [{ id: '1' }] });
        expect(kept).not.toHaveProperty('platforms');
    });

    it('drops provider values a movie has no field for', () => {
        const kept = filterRefreshValues('movies', { name: 'Parasite', seasons: 0, episode_total: 1, movie_parts: [] }, ['name'], {});
        expect(Object.keys(kept)).toEqual(['name']);
    });

    it('leaves anime and manga refreshes as they were', () => {
        const values = { name: 'Frieren', episode_total: 28, anime_parts: [] };
        expect(filterRefreshValues('anime', values, [], {})).toEqual(values);
    });
});
