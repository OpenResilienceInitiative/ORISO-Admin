import { describe, expect, it, vi } from 'vite-plus/test';
import { buildFixtureIndex } from './searchFixtures';

vi.mock('../../config/runtimeConfig', async (importOriginal) => {
    const config = await importOriginal<typeof import('../../config/runtimeConfig')>();
    return { ...config, runtimeConfig: { ...config.runtimeConfig, journeysEnabled: true } };
});

const greetingResults = (context: Parameters<typeof buildFixtureIndex>[0]) =>
    buildFixtureIndex(context).filter(
        ({ id }) => id.startsWith('greeting:platform@') || id.startsWith('erstantwort:texts@'),
    );

describe('greeting search with journeys enabled', () => {
    it('shows only the platform greeting when no Träger is selected', () => {
        expect(greetingResults({ role: 'platform' }).map(({ id }) => id)).toEqual([
            'greeting:platform@settings:permissions',
        ]);
    });

    it('opens the selected Träger’s own greeting via its Funktionszugriff page', () => {
        const results = greetingResults({
            role: 'platform',
            tenant: { id: '7', name: 'Springfield' },
        });

        expect(results.find(({ id }) => id.startsWith('erstantwort:texts@'))?.to).toBe(
            '/admin/tenants/7/global-settings',
        );
    });

    it('shows the signed-in Träger only its own greeting', () => {
        expect(greetingResults({ role: 'tenant', singleDomain: true }).map(({ id, to }) => [id, to])).toEqual([
            ['erstantwort:texts@settings:tenant-permissions', '/admin/theme-settings/permissions'],
        ]);
    });
});
