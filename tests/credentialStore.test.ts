// Ported from upstream 4.0.1 (tests/credentialStore.test.ts), adapted to the fork's credential paths:
// steamSync.apiKey plus each provider's apiKey and clientSecret.
import { describe, expect, it, vi } from 'vitest';
import * as obsidian from 'obsidian';
import { CredentialStore, getSecretStorage } from '../src/services/CredentialStore';
import { DEFAULT_SETTINGS } from '../src/constants';

function storage() {
    const values = new Map<string, string>();
    return { values, getSecret: (id: string) => values.get(id) ?? null, setSecret: (id: string, secret: string) => { values.set(id, secret); } };
}

describe('CredentialStore', () => {
    it('only reads Secret Storage on compatible Obsidian versions', () => {
        const version = vi.spyOn(obsidian, 'requireApiVersion').mockReturnValue(false);
        const getStorage = vi.fn(storage);
        const app = Object.defineProperty({}, 'secretStorage', { get: getStorage }) as Pick<obsidian.App, 'secretStorage'>;
        try {
            expect(getSecretStorage(app)).toBeUndefined();
            expect(getStorage).not.toHaveBeenCalled();
            version.mockReturnValue(true);
            expect(getSecretStorage(app)).toBe(getStorage.mock.results[0].value);
            expect(version).toHaveBeenLastCalledWith('1.11.4');
        } finally { version.mockRestore(); }
    });

    it('migrates plain-text keys without changing runtime values and restores them on next load', async () => {
        const secrets = storage(); const store = new CredentialStore(secrets);
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.steamSync.apiKey = 'steam-key';
        settings.integrations!.providers.igdb.apiKey = 'igdb-id';
        settings.integrations!.providers.igdb.clientSecret = 'igdb-secret';
        settings.integrations!.providers.tmdb.apiKey = 'tmdb-key';
        let persisted: unknown;
        await store.save(settings, async data => { persisted = data; });
        const json = JSON.stringify(persisted);
        for (const secret of ['steam-key', 'igdb-id', 'igdb-secret', 'tmdb-key']) expect(json).not.toContain(secret);
        expect(settings.steamSync.apiKey).toBe('steam-key');
        const restored = new CredentialStore(secrets).restore(persisted) as typeof settings;
        expect(restored.steamSync.apiKey).toBe('steam-key');
        expect(restored.integrations!.providers.igdb.clientSecret).toBe('igdb-secret');
        expect(restored.integrations!.providers.tmdb.apiKey).toBe('tmdb-key');
    });

    it('reports plain-text keys as needing migration only when Secret Storage is available', () => {
        const settings = structuredClone(DEFAULT_SETTINGS);
        expect(new CredentialStore(storage()).needsMigration(settings)).toBe(false);
        settings.integrations!.providers.hardcover.apiKey = 'hardcover-key';
        expect(new CredentialStore(storage()).needsMigration(settings)).toBe(true);
        expect(new CredentialStore().needsMigration(settings)).toBe(false);
    });

    it('does not remove old keys if writing settings fails during rotation', async () => {
        const secrets = storage(); const store = new CredentialStore(secrets);
        const settings = structuredClone(DEFAULT_SETTINGS); settings.steamSync.apiKey = 'old';
        let persisted: unknown; await store.save(settings, async data => { persisted = data; });
        settings.steamSync.apiKey = 'new';
        await expect(store.save(settings, async () => { throw new Error('Disk full'); })).rejects.toThrow(/previous saved settings/);
        expect((new CredentialStore(secrets).restore(persisted) as typeof settings).steamSync.apiKey).toBe('old');
        expect([...secrets.values.values()]).not.toContain('new');
    });

    it('clears replaced and removed keys only after settings were saved', async () => {
        const secrets = storage(); const store = new CredentialStore(secrets);
        const settings = structuredClone(DEFAULT_SETTINGS); settings.steamSync.apiKey = 'old-key';
        await store.save(settings, async () => {});
        settings.steamSync.apiKey = 'new-key'; await store.save(settings, async () => {});
        expect([...secrets.values.values()]).not.toContain('old-key');
        settings.steamSync.apiKey = ''; await store.save(settings, async () => {});
        expect([...secrets.values.values()]).not.toContain('new-key');
    });

    it('serializes overlapping saves so the latest key wins without leaking plain text', async () => {
        const secrets = storage(); const store = new CredentialStore(secrets);
        const settings = structuredClone(DEFAULT_SETTINGS); const outputs: unknown[] = [];
        settings.steamSync.apiKey = 'first'; const first = store.save(settings, async data => { outputs.push(data); });
        settings.steamSync.apiKey = 'second'; const second = store.save(settings, async data => { outputs.push(data); });
        await Promise.all([first, second]);
        expect((new CredentialStore(secrets).restore(outputs[1]) as typeof settings).steamSync.apiKey).toBe('second');
        expect(JSON.stringify(outputs)).not.toContain('second');
    });

    it('keeps keys in settings as before on Obsidian without Secret Storage', async () => {
        const settings = structuredClone(DEFAULT_SETTINGS); settings.steamSync.apiKey = 'legacy-key';
        let persisted: unknown; await new CredentialStore().save(settings, async data => { persisted = data; });
        expect((persisted as typeof settings).steamSync.apiKey).toBe('legacy-key');
    });

    it('keeps references and reports keys this device cannot read', async () => {
        const id = 'lorebase-credential-aabb-1234';
        const settings = { steamSync: { apiKey: '' }, credentialRefs: { 'steamSync.apiKey': id } };
        const secrets = storage(); const store = new CredentialStore(secrets);
        const restored = store.restore(settings); let persisted: unknown;
        expect(store.unresolvedPaths()).toEqual(['steamSync.apiKey']);
        await store.save(restored, async data => { persisted = data; });
        expect((persisted as typeof settings).credentialRefs['steamSync.apiKey']).toBe(id);
    });

    it('never falls back to writing plain text when Secret Storage fails', async () => {
        const settings = structuredClone(DEFAULT_SETTINGS); settings.steamSync.apiKey = 'do-not-leak';
        const persist = vi.fn();
        await expect(new CredentialStore({ getSecret: () => null, setSecret: () => { throw new Error('Locked'); } }).save(settings, persist)).rejects.toThrow(/securely/);
        expect(persist).not.toHaveBeenCalled();
    });
});
