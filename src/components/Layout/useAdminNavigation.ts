import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import routePathNames, { addonServiceURL } from '../../appConfig';
import { getDefaultSettingsPath, getSettingsTabs } from '../../constants/settingsTabs';
import { useAppConfigContext } from '../../context/useAppConfig';
import { ReleaseToggle } from '../../enums/ReleaseToggle';
import { UserRole } from '../../enums/UserRole';
import { useReleasesToggle } from '../../hooks/useReleasesToggle.hook';
import { useUserPermissions } from '../../hooks/useUserPermission';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { addonNavigationEntries, addonNavItems } from '../../addons/addonNavigation';
import { useAddonNavigationRegistry } from '../../pages/Addons/useAddons';
import type { AdminSidebarNavItem } from './AdminSidebar';
import { buildAdminNavItems } from './adminNavItems';
import { buildAdminNavTree } from './adminNavTree';

/**
 * Everything the navigation shows for the signed-in admin, resolved once:
 * sidebar and mobile bar render it, Home (ORISO-Admin#1323) builds its tiles
 * from it — so no surface can offer an area another one hides.
 *
 * `restricted` strips the layout down to logout only (#891).
 */
export const useAdminNavigation = ({ restricted = false }: { restricted?: boolean } = {}) => {
    const { t, i18n } = useTranslation();
    const { settings } = useAppConfigContext();
    const { can } = useUserPermissions();
    const { hasRole, isSuperAdmin, isStatisticsReader, isTechnicalAccount, tokenUnreadable } = useUserRoles();
    const { isEnabled: isReleaseEnabled } = useReleasesToggle();

    const shouldShowThemeSettings =
        (settings.multitenancyWithSingleDomainEnabled && hasRole(UserRole.TenantAdmin)) ||
        (!settings.multitenancyWithSingleDomainEnabled && hasRole(UserRole.SingleTenantAdmin));
    const isTenantSettingsEditEnabled = isReleaseEnabled(ReleaseToggle.TENANT_ADMIN_SETTINGS_EDIT);
    const canManageServiceNotices = isSuperAdmin && !isTechnicalAccount && !tokenUnreadable;

    // Add-on apps in `admin.navigation`; without an answer from the AddonService there are none.
    const registry = useAddonNavigationRegistry(!restricted && !isStatisticsReader && !tokenUnreadable);
    const navLanguage = i18n.resolvedLanguage || i18n.language;
    const addonItems = useMemo(
        () => addonNavItems(addonNavigationEntries(registry.data?.addons ?? []), navLanguage || 'de', addonServiceURL),
        [registry.data, navLanguage],
    );

    const navLabel = (key: string, fallbackKey: string) => t(key, t(fallbackKey));
    const labels = {
        account: navLabel('sidebar.account', 'profile.title'),
        addons: navLabel('sidebar.addons', 'addons.title'),
        agency: navLabel('sidebar.agency', 'agency'),
        home: navLabel('sidebar.home', 'home.title'),
        links: navLabel('sidebar.links', 'links.navTitle'),
        logout: navLabel('sidebar.logout', 'logout'),
        logs: navLabel('sidebar.logs', 'logs.title'),
        settings: navLabel('sidebar.settings', 'settings.title'),
        statistics: navLabel('sidebar.statistics', 'statistic.title'),
        tenants: navLabel('sidebar.tenants', 'tenants.navTitle'),
        users: navLabel('sidebar.users', 'users.allUsers'),
    };

    const settingsContext = {
        isSuperAdmin,
        canManageServiceNotices,
        shouldShowThemeSettings,
        can,
        isTenantSettingsEditEnabled,
        hasRole,
    };

    const navItems = restricted
        ? []
        : buildAdminNavItems({
              isSuperAdmin,
              isStatisticsReader,
              hasRole,
              can,
              labels,
              settingsPath: getDefaultSettingsPath(settingsContext),
              addonItems,
          });

    const tree = useMemo(
        () =>
            // A Statistik-Leser·in has no sections with subsections (ORISO-UserService#1666).
            restricted || isStatisticsReader
                ? {}
                : buildAdminNavTree({
                      isSuperAdmin,
                      hasRole,
                      can,
                      canManageServiceNotices,
                      shouldShowThemeSettings,
                      isTenantSettingsEditEnabled,
                  }),
        [
            can,
            canManageServiceNotices,
            hasRole,
            isSuperAdmin,
            isStatisticsReader,
            isTenantSettingsEditEnabled,
            restricted,
            shouldShowThemeSettings,
        ],
    );

    const accountItem: AdminSidebarNavItem | undefined = restricted
        ? undefined
        : {
              key: 'account',
              to: routePathNames.userProfile,
              label: labels.account,
              iconPath: routePathNames.userProfile,
          };

    return {
        navItems,
        accountItem,
        tree,
        settingsTabs: restricted || isStatisticsReader ? [] : getSettingsTabs(settingsContext),
        logoutLabel: labels.logout,
        navLanguage,
    };
};
