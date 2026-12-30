import routePathNames from '../appConfig';
import type { AdminSidebarNavItem } from '../components/Layout/AdminSidebar';
import { ADMIN_NAVIGATION_SLOT, localizedText, type AddonApp, type AvailableAddon } from './addonTypes';

/** An add-on app with an entry of its own in the main navigation. */
export interface AddonNavigationEntry {
    addon: AvailableAddon;
    app: AddonApp;
    to: string;
}

export const addonNavigationPath = (addonName: string, appId: string) =>
    `${routePathNames.addonApps}/${encodeURIComponent(addonName)}/${encodeURIComponent(appId)}`;

/** The `admin.navigation` apps the registry offers the caller, in registry order. */
export const addonNavigationEntries = (addons: AvailableAddon[]): AddonNavigationEntry[] =>
    addons.flatMap((addon) =>
        (addon.apps ?? [])
            .filter((app) => app.slots?.includes(ADMIN_NAVIGATION_SLOT))
            .map((app) => ({ addon, app, to: addonNavigationPath(addon.name, app.id) })),
    );

/**
 * Navigation entries for those apps: the app's title and its icon from the AddonService (a path
 * relative to the API origin). The key is unique per add-on and app and cannot collide with the
 * built-in sections.
 */
export const addonNavItems = (
    entries: AddonNavigationEntry[],
    language: string,
    baseUrl: string,
): AdminSidebarNavItem[] =>
    entries.map((entry) => ({
        key: `addon:${entry.addon.name}:${entry.app.id}`,
        to: entry.to,
        label: localizedText(entry.app.title, language, entry.app.id),
        iconPath: entry.to,
        addon: {
            description: localizedText(entry.app.description, language, '') || undefined,
            titles: Object.values(entry.app.title ?? {}),
        },
        iconUrl: entry.app.icon ? `${baseUrl}${entry.app.icon}` : undefined,
        activeMatch: { paths: [`${entry.to}/`], mode: 'startsWith' },
    }));
