import { describe, expect, it } from 'vitest';
import { renderMangaPartsYaml, renderPartsYaml } from '../src/services/integrations/shared';

/**
 * Reads a double-quoted scalar back. JSON string escapes are a subset of YAML's
 * double-quoted escapes, so JSON.parse decodes them the same way YAML would.
 */
function readQuoted(yaml: string, key: string): unknown {
    const line = yaml.split('\n').find((entry) => entry.trim().startsWith(`${key}:`) || entry.trim().startsWith(`- ${key}:`));
    expect(line).toBeDefined();
    return JSON.parse(line!.slice(line!.indexOf(':') + 1).trim());
}

describe('season and volume list YAML', () => {
    it('keeps titles with backslashes, quotes and line breaks intact on one line', () => {
        const title = 'Season 1: "Pilot" \\ Part\nTwo';
        const yaml = renderPartsYaml([{
            id: 'season-1',
            kind: 'season',
            title,
            seasonNumber: 1,
            episodeCurrent: 0,
            episodeTotal: 10,
            status: 'planned',
        }], true);

        expect(yaml.split('\n')).toHaveLength(7);
        expect(readQuoted(yaml, 'title')).toBe(title);
        expect(readQuoted(yaml, 'kind')).toBe('season');
    });

    it('escapes every quoted field in volume lists', () => {
        const yaml = renderMangaPartsYaml([{
            id: 'vol-"1"',
            kind: 'volume',
            title: 'Vol. 1 \\ Extra',
            volumeNumber: 1,
            chapterCurrent: 0,
            chapterTotal: null,
            status: 'pla"nned',
        }]);

        expect(readQuoted(yaml, 'id')).toBe('vol-"1"');
        expect(readQuoted(yaml, 'title')).toBe('Vol. 1 \\ Extra');
        expect(readQuoted(yaml, 'status')).toBe('pla"nned');
    });
});
