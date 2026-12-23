import { describe, expect, it } from 'vite-plus/test';
import { adminPageEntries, ownAddonTenant } from './AddonsLayout';

describe('ownAddonTenant', () => {
    it('mounts add-on pages for the platform, not for a Träger the platform admin picked', () => {
        expect(ownAddonTenant(true, 0, { id: 0, name: 'Plattform' })).toEqual({ id: 0, name: 'Plattform' });
    });

    it('uses the Träger from the token, and the loaded Träger when the token has none', () => {
        expect(ownAddonTenant(false, 7, { id: 9, name: 'Caritas &amp; Co' })).toEqual({ id: 7, name: 'Caritas & Co' });
        expect(ownAddonTenant(false, null, { id: '9' })).toEqual({ id: 9, name: undefined });
        expect(ownAddonTenant(false, null, undefined)).toBeNull();
    });
});

describe('adminPageEntries', () => {
    it('makes tabs of admin.page apps, but not of apps with a navigation entry of their own', () => {
        const entries = adminPageEntries([
            {
                name: 'befragungen',
                version: '0.1.0',
                entry: '/e.js',
                apiBase: '/api',
                apps: [
                    { id: 'editor', slots: ['admin.navigation', 'admin.page'] },
                    { id: 'settings', slots: ['admin.page'] },
                    { id: 'participate', slots: ['asker.navigation'] },
                ],
            },
        ]);
        expect(entries.map((entry) => entry.app.id)).toEqual(['settings']);
    });
});
