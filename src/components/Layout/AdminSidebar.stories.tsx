import type { Meta, StoryObj } from '@storybook/react-vite';
import { Layout } from 'antd';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, waitFor } from 'storybook/test';
import routePathNames from '../../appConfig';
import { Resource } from '../../enums/Resource';
import { UserRole } from '../../enums/UserRole';
import { AdminSidebar, type AdminSidebarNavItem } from './AdminSidebar';
import { buildAdminNavItems } from './adminNavItems';
import { canFor, hasRoleFor } from './adminNavFixtures';
import { DARK_SCHEME_GLOBALS, textContrast } from '../../utils/storybook/darkSchemeStory';
import { expectRootTextAt200 } from '../../utils/storybook/textScaleStory';

// Pre-resolved nav items (the wrapper builds these from permissions; the sidebar just renders them).
const settingsItem: AdminSidebarNavItem = {
    key: 'theme',
    to: routePathNames.themeSettings,
    label: 'Einstellungen',
    iconPath: routePathNames.themeSettings,
    activeMatch: { paths: [routePathNames.themeSettings], mode: 'includes' },
};
const tenantsItem: AdminSidebarNavItem = {
    key: 'tenants',
    to: routePathNames.tenants,
    label: 'Mandanten',
    iconPath: routePathNames.tenants,
    activeMatch: { paths: [routePathNames.tenants], mode: 'includes' },
};
const agencyItem: AdminSidebarNavItem = {
    key: 'agency',
    to: routePathNames.agency,
    label: 'Beratungsstellen',
    iconPath: routePathNames.agency,
    activeMatch: { paths: [routePathNames.agency], mode: 'includes' },
};
const usersItem: AdminSidebarNavItem = {
    key: 'counselors',
    to: routePathNames.users,
    label: 'Benutzer',
    iconPath: '/admin/users',
    activeMatch: { paths: ['/admin/users'], mode: 'includes' },
};
const statisticsItem: AdminSidebarNavItem = {
    key: 'statistics',
    to: routePathNames.statistic,
    label: 'Statistik',
    iconPath: routePathNames.statistic,
};
const linksItem: AdminSidebarNavItem = {
    key: 'links',
    to: routePathNames.links,
    label: 'Einladen',
    iconPath: routePathNames.links,
    activeMatch: { paths: [`${routePathNames.links}/`], mode: 'startsWith' },
};
const logsItem: AdminSidebarNavItem = {
    key: 'logs',
    to: routePathNames.logs,
    label: 'Logs',
    iconPath: routePathNames.logs,
    end: true,
};

const accountItem: AdminSidebarNavItem = {
    key: 'account',
    to: routePathNames.userProfile,
    label: 'Mein Konto',
    iconPath: routePathNames.userProfile,
};

const activityLogs = {
    label: 'Aktivitätsprotokolle',
    items: [
        {
            key: 'case-handover-logs',
            to: routePathNames.caseHandoverLogs,
            label: 'Fallübergaben',
            iconPath: routePathNames.caseHandoverLogs,
        },
        {
            key: 'inactive-audit-logs',
            to: routePathNames.inactiveAccountAuditLogs,
            label: 'Inaktive Konten',
            iconPath: routePathNames.inactiveAccountAuditLogs,
        },
    ] as AdminSidebarNavItem[],
};

const meta = {
    title: 'Molecules/AdminSidebar',
    component: AdminSidebar,
    parameters: { layout: 'fullscreen' },
    // Fit the preview viewport unless a story explicitly simulates a fixed screen height.
    // Sider must live inside an antd Layout; `protectedLayout` pulls in the app sidebar styles.
    decorators: [
        (Story, { parameters }) => (
            <div
                className="adminSidebarStoryFrame"
                style={{
                    display: 'flex',
                    height: (parameters.frameHeight as number | undefined) ?? 'min(760px, 100dvh)',
                }}
            >
                <style>{`.adminSidebarStoryFrame .ant-layout-sider{height:100%!important;min-height:0!important}`}</style>
                <Layout className="protectedLayout" style={{ height: '100%', minHeight: 0 }}>
                    <Story />
                </Layout>
            </div>
        ),
    ],
    args: {
        account: accountItem,
        logout: { label: 'Abmelden', onLogout: () => {} },
        lang: 'de',
        currentPath: routePathNames.agency,
    },
} satisfies Meta<typeof AdminSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Super-admin: every top-level entry plus the grouped activity-logs section. */
export const SuperAdmin: Story = {
    args: {
        items: [settingsItem, tenantsItem, agencyItem, usersItem, statisticsItem, linksItem, logsItem],
        activityLogs,
    },
};

/**
 * Tenant admin: a tenant-scoped admin sees settings, users, statistics and links — but not
 * the super-admin-only tenants entry, and (lacking Agency read) no agencies entry. Shows the
 * different visibility rules vs. the super-admin rail.
 */
export const TenantAdmin: Story = {
    args: {
        items: [settingsItem, usersItem, statisticsItem, linksItem],
        currentPath: routePathNames.themeSettings,
    },
};

/**
 * Agency admin: only the agencies and users entries (no tenants/settings/logs, and no links —
 * invite links create tenants or counsellors, which is a Träger/platform admin job).
 */
export const AgencyAdmin: Story = {
    args: {
        items: [agencyItem, usersItem],
        currentPath: routePathNames.agency,
    },
};

/** Minimal access: no top-level entries — just the account link and logout. */
export const MinimalAccess: Story = {
    args: {
        items: [],
        currentPath: routePathNames.userProfile,
    },
};

/**
 * Träger admin who also holds `user-admin` — the role mix that reported the duplicate "Logs"
 * menu (ORISO-Admin#84). Unlike the other stories, the items here come from the **real**
 * `buildAdminNavItems` builder, so this story shows production output and fails visibly if the
 * log views are ever split back into two nav entries.
 */
export const TenantAdminWithUserAdmin: Story = {
    args: {
        items: buildAdminNavItems({
            isSuperAdmin: false,
            hasRole: hasRoleFor(UserRole.TenantAdmin, UserRole.UserAdmin),
            can: canFor(
                Resource.Tenant,
                Resource.LegalText,
                Resource.Consultant,
                Resource.AgencyAdminUser,
                Resource.TenantAdminUser,
                Resource.Statistic,
            ),
            labels: {
                account: 'Mein Konto',
                addons: 'Add-ons',
                agency: 'Beratungsstellen',
                home: 'Home',
                links: 'Einladen',
                logs: 'Logs',
                settings: 'Einstellungen',
                statistics: 'Statistik',
                tenants: 'Mandanten',
                users: 'Benutzer',
            },
            settingsPath: `${routePathNames.themeSettings}/general`,
        }),
        currentPath: routePathNames.logs,
    },
};

/**
 * Beratungsstellen-Admin (`restricted-agency-admin` + `user-admin`) — the lowest admin level, and
 * the one a platform-admin test account never exercises. Real builder output: one "Logs" entry,
 * same as every other role.
 */
export const RestrictedAgencyAdmin: Story = {
    args: {
        items: buildAdminNavItems({
            isSuperAdmin: false,
            hasRole: hasRoleFor(UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin),
            can: canFor(Resource.Agency, Resource.Consultant),
            labels: {
                account: 'Mein Konto',
                addons: 'Add-ons',
                agency: 'Beratungsstellen',
                home: 'Home',
                links: 'Einladen',
                logs: 'Logs',
                settings: 'Einstellungen',
                statistics: 'Statistik',
                tenants: 'Träger',
                users: 'Benutzer',
            },
            settingsPath: `${routePathNames.themeSettings}/legal`,
        }),
        currentPath: routePathNames.logs,
    },
};

/**
 * Statistik-Leser·in (ORISO-UserService#1666): a read-only statistics account. Real builder
 * output — exactly one entry, "Statistik", and no Home.
 */
export const StatisticsReader: Story = {
    args: {
        items: buildAdminNavItems({
            isSuperAdmin: false,
            isStatisticsReader: true,
            hasRole: hasRoleFor(UserRole.StatisticsReader),
            can: canFor(Resource.Statistic),
            labels: {
                account: 'Mein Konto',
                addons: 'Add-ons',
                agency: 'Beratungsstellen',
                home: 'Home',
                links: 'Einladen',
                logs: 'Logs',
                settings: 'Einstellungen',
                statistics: 'Statistik',
                tenants: 'Träger',
                users: 'Benutzer',
            },
            settingsPath: `${routePathNames.themeSettings}/legal`,
        }),
        currentPath: routePathNames.statistic,
    },
};

/** Focus on the grouped "activity logs" section below the main items. */
export const WithActivityLogs: Story = {
    args: {
        items: [settingsItem, usersItem],
        activityLogs,
        currentPath: routePathNames.caseHandoverLogs,
    },
};

/**
 * Personal dark scheme (prefers-color-scheme: dark). The active pill sits on primary-FIXED with
 * on-primary-fixed ink, a pair that keeps its tone in every scheme. On primary-container the dark
 * ink fell to 2.1:1, because that container turns deep red in dark.
 */
export const DarkSchemeActiveItem: Story = {
    args: {
        items: [settingsItem, tenantsItem, agencyItem, usersItem, statisticsItem, linksItem, logsItem],
    },
    globals: DARK_SCHEME_GLOBALS,
    play: async ({ canvasElement }) => {
        const active = canvasElement.querySelector('ul.upperSidebar > li.menuItem > a.active');
        const label = active?.querySelector('span');
        await expect(label).toBeTruthy();
        await expect(textContrast(label as Element)).toBeGreaterThanOrEqual(4.5);
    },
};

/** The Träger admin's rail as on Dev: eight entries, account and leave. */
const traegerRailItems = buildAdminNavItems({
    isSuperAdmin: false,
    hasRole: hasRoleFor(UserRole.TenantAdmin, UserRole.UserAdmin),
    can: canFor(
        Resource.Tenant,
        Resource.Agency,
        Resource.LegalText,
        Resource.Consultant,
        Resource.AgencyAdminUser,
        Resource.TenantAdminUser,
        Resource.Statistic,
    ),
    labels: {
        account: 'Mein Account',
        addons: 'Add-ons',
        agency: 'Beratungsstellen',
        home: 'Home',
        links: 'Einladen',
        logs: 'Logs',
        settings: 'Einstellungen',
        statistics: 'Statistiken',
        tenants: 'Träger',
        users: 'Konten',
    },
    settingsPath: `${routePathNames.themeSettings}/general`,
});

const railText200Args = {
    items: traegerRailItems,
    account: { ...accountItem, label: 'Mein Account' },
    logout: { label: 'Verlassen', onLogout: () => {} },
    currentPath: routePathNames.home,
};

/** No entry is cut off at the window edge or covered, and no label is clipped mid-word. */
const expectRailIntact = async (canvasElement: HTMLElement) => {
    await expectRootTextAt200();
    const rail = canvasElement.querySelector('.ant-layout-sider')!.getBoundingClientRect();
    const lower = canvasElement.querySelector<HTMLElement>('ul.lowerSidebar')!;
    const upper = canvasElement.querySelector<HTMLElement>('ul.upperSidebar')!;
    // The account group is never squeezed: "Mein Account" and "Verlassen" are always whole.
    await expect(lower.scrollHeight).toBeLessThanOrEqual(lower.clientHeight + 1);
    const lowest = Math.max(
        ...[...lower.querySelectorAll('a, button')].map((entry) => entry.getBoundingClientRect().bottom),
    );
    await expect(lowest).toBeLessThanOrEqual(rail.bottom + 1);
    await expect(upper.getBoundingClientRect().bottom).toBeLessThanOrEqual(lower.getBoundingClientRect().top + 1);
    const clippedLabels = [...canvasElement.querySelectorAll<HTMLElement>('.menuItem span')]
        .filter((label) => label.scrollWidth > label.clientWidth + 1)
        .map((label) => label.textContent);
    await expect(clippedLabels).toEqual([]);
    return { upper };
};

/**
 * 200 % text on a 1440x900 desktop (ORISO-Admin#1742). The rail grows with the text, the icons give
 * up the room, and all ten entries fit in one column: nothing scrolls, "Logs" and "Verlassen" stay
 * in view.
 */
export const TextSize200Desktop: Story = {
    args: railText200Args,
    parameters: { frameHeight: 900 },
    globals: { viewport: { value: 'desktop', isRotated: false }, textScale: '2' },
    play: async ({ canvas, canvasElement }) => {
        const { upper } = await expectRailIntact(canvasElement);
        await expect(upper.scrollHeight).toBeLessThanOrEqual(upper.clientHeight + 1);
        await expect(canvas.getByRole('link', { name: 'Logs' })).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'Verlassen' })).toBeVisible();
    },
};

/**
 * 200 % text on a 1280x800 laptop, the smallest desktop QA measured: the Träger rail still fits
 * without its own scroll area. Should a longer rail ever outgrow the window, only the upper list
 * scrolls; "Mein Account" and "Verlassen" stay whole (checked in `expectRailIntact`).
 */
export const TextSize200Laptop: Story = {
    args: railText200Args,
    parameters: { frameHeight: 800 },
    globals: { viewport: { value: 'laptop', isRotated: false }, textScale: '2' },
    play: async ({ canvas, canvasElement }) => {
        const { upper } = await expectRailIntact(canvasElement);
        await expect(upper.scrollHeight).toBeLessThanOrEqual(upper.clientHeight + 1);
        await expect(canvas.getByRole('link', { name: 'Logs' })).toBeVisible();
        // The build label (ORISO-Admin#1778) stays on one line inside the rail.
        const label = canvasElement.querySelector<HTMLElement>('.sidebarBuildIdentity')!;
        const lineHeight = parseFloat(getComputedStyle(label).lineHeight);
        await expect(label.getBoundingClientRect().height).toBeLessThanOrEqual(lineHeight + 1);
        await expect(label.getBoundingClientRect().bottom).toBeLessThanOrEqual(
            canvasElement.querySelector('.ant-layout-sider')!.getBoundingClientRect().bottom + 1,
        );
        // A deployed build also names the platform version, which takes a second line (as on Dev).
        // The menu must still fit without its own scroll area.
        label.textContent = 'v2.0.21 - 9ca7a72';
        await expect(upper.scrollHeight).toBeLessThanOrEqual(upper.clientHeight + 1);
    },
};

/** A short window keeps account actions in place while the main menu scrolls. */
export const ShortWindow: Story = {
    args: SuperAdmin.args,
    parameters: { frameHeight: 480 },
    play: async ({ canvasElement }) => {
        const upper = canvasElement.querySelector<HTMLElement>('.upperSidebar')!;
        const lower = canvasElement.querySelector<HTMLElement>('.lowerSidebar')!;
        const idle = 'rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)';
        const rail = upper.closest('.ant-layout-sider')!.getBoundingClientRect();
        const expectSpacing = async (group: HTMLElement) => {
            const box = group.getBoundingClientRect();
            const button = group.querySelector('a')!.getBoundingClientRect();
            await expect(rail.right - box.right).toBeLessThanOrEqual(4);
            await expect(box.left + group.clientWidth - button.right).toBeGreaterThanOrEqual(4);
            await expect(button.left - rail.left).toBe(22);
        };
        await expectSpacing(upper);
        await expectSpacing(lower);
        const width = upper.clientWidth;
        await expect(upper.scrollHeight).toBeGreaterThan(upper.clientHeight);
        await expect(lower.scrollHeight).toBeLessThanOrEqual(lower.clientHeight + 1);
        if (window.matchMedia('(forced-colors: active)').matches || !CSS.supports('scrollbar-color', 'auto')) {
            await expect(getComputedStyle(upper).scrollbarWidth).not.toBe('none');
            return;
        }
        await expect(getComputedStyle(upper).scrollbarColor).toBe(idle);
        await expect(getComputedStyle(lower).scrollbarColor).toBe(idle);
        const start = upper.scrollTop;
        upper.scrollTop = start === 0 ? 100 : 0;
        await waitFor(() => expect(getComputedStyle(upper).scrollbarColor).not.toBe(idle));
        await expect(upper.clientWidth).toBe(width);
        await waitFor(() => expect(getComputedStyle(upper).scrollbarColor).toBe(idle), { timeout: 2000 });
        await expect(upper.scrollTop).not.toBe(start);

        // Simulate a short window where even the account group overflows.
        const { maxHeight } = lower.style;
        try {
            lower.style.maxHeight = '90px';
            await expect(lower.scrollHeight).toBeGreaterThan(lower.clientHeight);
            await expectSpacing(lower);
            lower.scrollTop = 40;
            await waitFor(() => expect(getComputedStyle(lower).scrollbarColor).not.toBe(idle));
            await expect(getComputedStyle(upper).scrollbarColor).toBe(idle);
            await waitFor(() => expect(getComputedStyle(lower).scrollbarColor).toBe(idle), { timeout: 2000 });
        } finally {
            lower.style.maxHeight = maxHeight;
        }
    },
};
