import { describe, expect, it } from 'vite-plus/test';
import routePathNames from '../appConfig';
import { resolveActiveNavKey } from '../components/Layout/resolveActiveNavKey';
import { addonNavItems, addonNavigationEntries, addonNavigationPath } from './addonNavigation';
import type { AvailableAddon } from './addonTypes';

const surveys: AvailableAddon = {
    name: 'befragungen',
    version: '0.1.0',
    entry: '/service/addons/befragungen/ui/entry.js',
    apiBase: '/service/addons/befragungen/api',
    apps: [
        {
            id: 'editor',
            title: { de: 'Befragungen', en: 'Surveys' },
            slots: ['admin.navigation'],
            icon: '/service/addons/befragungen/ui/icons/editor.svg',
        },
        { id: 'settings', title: { de: 'Einstellungen' }, slots: ['admin.page'] },
        { id: 'participate', title: { de: 'Fragebögen' }, slots: ['asker.navigation'] },
    ],
};

describe('addonNavigationEntries', () => {
    it('takes only apps in admin.navigation', () => {
        const entries = addonNavigationEntries([surveys]);
        expect(entries.map((entry) => entry.app.id)).toEqual(['editor']);
        expect(entries[0].to).toBe(`${routePathNames.addonApps}/befragungen/editor`);
    });

    it('encodes names and app ids in the path', () => {
        expect(addonNavigationPath('a b', 'c/d')).toBe(`${routePathNames.addonApps}/a%20b/c%2Fd`);
    });
});

describe('addonNavItems', () => {
    it('uses the localized title and the icon from the AddonService origin', () => {
        const [item] = addonNavItems(addonNavigationEntries([surveys]), 'en', 'https://api.example');
        expect(item).toMatchObject({
            key: 'addon:befragungen:editor',
            label: 'Surveys',
            iconUrl: 'https://api.example/service/addons/befragungen/ui/icons/editor.svg',
        });
    });

    it('has no icon URL when the app has no icon', () => {
        const app = { ...surveys.apps[0], icon: undefined };
        const [item] = addonNavItems(addonNavigationEntries([{ ...surveys, apps: [app] }]), 'de', '');
        expect(item.label).toBe('Befragungen');
        expect(item.iconUrl).toBeUndefined();
    });

    it('stays the active entry on sub-paths of the app', () => {
        const items = addonNavItems(addonNavigationEntries([surveys]), 'de', '');
        expect(resolveActiveNavKey(items, `${routePathNames.addonApps}/befragungen/editor/results/7`)).toBe(
            'addon:befragungen:editor',
        );
        expect(resolveActiveNavKey(items, routePathNames.addons)).toBeUndefined();
    });
});
