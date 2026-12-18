import routePathNames from '../../appConfig';
import { canOpenTenantLegalSettings } from '../../constants/agencyAdminLanding';
import {
    canReadCaseHandoverAdmin,
    canSeeCaseSharingLogsFor,
    canSeeConfigurationLogsFor,
    canSeeDeletionAuditLogsFor,
    canSeeInactiveAuditLogsFor,
    canSeeSupervisorLogs,
    type CanFn,
    type HasRoleFn,
} from '../../constants/caseHandoverAccess';
import { canSeeLinksSection } from '../../constants/linksAccess';
import { canSeeAddonsSection } from '../../constants/addonsAccess';
import { PermissionAction } from '../../enums/PermissionAction';
import { Resource } from '../../enums/Resource';
import { AdminSidebarNavItem } from './AdminSidebar';

/** Resolved sidebar labels. Kept as plain strings so this module stays free of i18n/React. */
export interface AdminNavLabels {
    account: string;
    addons: string;
    agency: string;
    home: string;
    links: string;
    logs: string;
    settings: string;
    statistics: string;
    tenants: string;
    users: string;
}

export interface AdminNavContext {
    isSuperAdmin: boolean;
    /** A pure Statistik-Leser·in (ORISO-UserService#1666): statistics is the only destination. */
    isStatisticsReader?: boolean;
    hasRole: HasRoleFn;
    can: CanFn;
    labels: AdminNavLabels;
    /** Pre-resolved default settings route (depends on role + release toggles). */
    settingsPath: string;
    /** Entries of add-on apps in `admin.navigation`, as the registry offers them to this admin. */
    addonItems?: AdminSidebarNavItem[];
}

/**
 * Landing section of the "Users" nav entry: the first section the user may actually read.
 */
export const resolveUsersPage = (can: CanFn): string => {
    if (can(PermissionAction.Read, Resource.TenantAdminUser)) {
        return routePathNames.tenantAdmins;
    }
    if (can(PermissionAction.Read, Resource.AgencyAdminUser)) {
        return routePathNames.agencyAdmins;
    }
    if (can(PermissionAction.Read, Resource.Consultant)) {
        return routePathNames.consultants;
    }
    return routePathNames.userProfile;
};

/**
 * Landing tab of the "Logs" nav entry: the first log view the user may actually read. The order
 * mirrors the tab order in `LogsTabsLayout`.
 */
export const resolveLogsPage = (
    canReadSupervisorLogs: boolean,
    canReadCaseHandoverLogs: boolean,
    canReadInactiveAuditLogs: boolean,
    canReadDeletionAuditLogs = false,
    canReadAddonAuditLogs = false,
    canReadCaseSharingLogs = false,
    canReadConfigurationLogs = false,
): string | null => {
    if (canReadCaseHandoverLogs) {
        return routePathNames.caseHandoverLogs;
    }
    if (canReadSupervisorLogs) {
        return routePathNames.logs;
    }
    if (canReadCaseSharingLogs) {
        return routePathNames.caseSharingLogs;
    }
    if (canReadInactiveAuditLogs) {
        return routePathNames.inactiveAccountAuditLogs;
    }
    if (canReadDeletionAuditLogs) {
        return routePathNames.deletionAuditLogs;
    }
    if (canReadAddonAuditLogs) {
        return routePathNames.addonAuditLogs;
    }
    if (canReadConfigurationLogs) {
        return routePathNames.configurationLogs;
    }
    return null;
};

/**
 * Builds the upper sidebar nav items for the current user.
 *
 * Pure on purpose: all permission/role/feature input arrives via {@link AdminNavContext}, so the
 * visible navigation can be asserted per role without rendering the whole protected layout. The
 * log views used to be split over two nav entries, which rendered as a duplicate-looking menu for
 * every non-super-admin with `Read Consultant` (see ORISO-Admin#84) — `adminNavItems.test.ts`
 * guards against that class of bug.
 */
export const buildAdminNavItems = ({
    isSuperAdmin,
    isStatisticsReader = false,
    hasRole,
    can,
    labels,
    settingsPath,
    addonItems = [],
}: AdminNavContext): AdminSidebarNavItem[] => {
    const statisticsItem: AdminSidebarNavItem = {
        key: 'statistics',
        to: routePathNames.statistic,
        label: labels.statistics,
        iconPath: routePathNames.statistic,
    };

    // A Statistik-Leser·in has no Home: every other route sends them to statistics
    // (ORISO-UserService#1666), so a Home tile would only bounce.
    if (isStatisticsReader) {
        return can(PermissionAction.Read, Resource.Statistic) ? [statisticsItem] : [];
    }

    // Home is the start page for every admin (ORISO-Admin#1323): an overview of
    // the areas below, so it needs no permission of its own.
    const items: AdminSidebarNavItem[] = [
        { key: 'home', to: routePathNames.home, label: labels.home, iconPath: routePathNames.home },
    ];

    const canSeeSettingsMenu =
        can(PermissionAction.Read, Resource.Tenant) ||
        canOpenTenantLegalSettings(can(PermissionAction.Read, Resource.LegalText), hasRole);
    const canSeeCounsellorLogs = canSeeSupervisorLogs(isSuperAdmin, can);
    const canSeeInactiveAuditLogs = canSeeInactiveAuditLogsFor(isSuperAdmin, can);
    const canSeeCaseHandoverLogs = canReadCaseHandoverAdmin(isSuperAdmin, can);
    const logsPage = resolveLogsPage(
        canSeeCounsellorLogs,
        canSeeCaseHandoverLogs,
        canSeeInactiveAuditLogs,
        canSeeDeletionAuditLogsFor(isSuperAdmin, can),
        canSeeAddonsSection({ isSuperAdmin, can }),
        canSeeCaseSharingLogsFor(can),
        canSeeConfigurationLogsFor(isSuperAdmin, hasRole),
    );

    if (canSeeSettingsMenu) {
        items.push({
            key: 'theme',
            to: settingsPath,
            label: labels.settings,
            iconPath: routePathNames.themeSettings,
            activeMatch: { paths: [routePathNames.themeSettings], mode: 'includes' },
        });
    }
    if (isSuperAdmin && can(PermissionAction.Create, Resource.Tenant)) {
        items.push({
            key: 'tenants',
            to: routePathNames.tenants,
            label: labels.tenants,
            iconPath: routePathNames.tenants,
            activeMatch: { paths: [routePathNames.tenants], mode: 'includes' },
        });
    }
    // `Agency.read` is the only gate. An earlier role check additionally hid the entry from every
    // admin holding `restricted-agency-admin` without `agency-admin` — i.e. from the standard
    // Beratungsstellen-Admin bundle, which then had no path into its own agency (ORISO-Admin#917).
    // The list itself is filtered server-side to the admin's assigned agencies.
    if (can(PermissionAction.Read, Resource.Agency)) {
        items.push({
            key: 'agency',
            to: routePathNames.agency,
            label: labels.agency,
            iconPath: routePathNames.agency,
            activeMatch: { paths: [routePathNames.agency], mode: 'includes' },
        });
    }
    if (
        can(PermissionAction.Read, Resource.Consultant) ||
        can(PermissionAction.Read, Resource.AgencyAdminUser) ||
        can(PermissionAction.Read, Resource.TenantAdminUser)
    ) {
        items.push({
            key: 'counselors',
            to: resolveUsersPage(can),
            label: labels.users,
            iconPath: routePathNames.users,
            activeMatch: { paths: [routePathNames.users], mode: 'includes' },
        });
    }
    if (can(PermissionAction.Read, Resource.Statistic)) {
        items.push(statisticsItem);
    }
    if (canSeeLinksSection({ isSuperAdmin, hasRole })) {
        items.push({
            key: 'links',
            to: routePathNames.links,
            label: labels.links,
            iconPath: routePathNames.links,
            activeMatch: { paths: [`${routePathNames.links}/`], mode: 'startsWith' },
        });
    }
    if (canSeeAddonsSection({ isSuperAdmin, can })) {
        items.push({
            key: 'addons',
            to: routePathNames.addons,
            label: labels.addons,
            iconPath: routePathNames.addons,
            activeMatch: { paths: [routePathNames.addons], mode: 'startsWith' },
        });
    }
    // Add-on apps with an entry of their own: the registry already decided who sees them.
    items.push(...addonItems);
    // Every log view lives behind ONE "Logs" entry that opens a tabbed page (ORISO-Admin#84). The
    // platform admin already had exactly one entry; splitting it for the other roles is what made
    // the menu look duplicated. The entry lands on the first tab the role may read, and stays
    // highlighted across every `/admin/logs/...` sub-route.
    if (logsPage) {
        items.push({
            key: 'logs',
            to: logsPage,
            label: labels.logs,
            iconPath: routePathNames.logs,
            activeMatch: { paths: [routePathNames.logs], mode: 'startsWith' },
        });
    }

    return items;
};
