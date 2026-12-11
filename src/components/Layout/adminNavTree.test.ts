import { describe, expect, it } from 'vite-plus/test';
import routePathNames from '../../appConfig';
import { PermissionAction } from '../../enums/PermissionAction';
import { Resource } from '../../enums/Resource';
import { UserRole } from '../../enums/UserRole';
import { buildAdminNavTree, type AdminNavTreeContext } from './adminNavTree';

const base: Omit<AdminNavTreeContext, 'can' | 'hasRole' | 'isSuperAdmin'> = {
    canManageServiceNotices: false,
    shouldShowThemeSettings: true,
    isTenantSettingsEditEnabled: false,
};

const ids = (tree: ReturnType<typeof buildAdminNavTree>, key: string) => tree[key].map((entry) => entry.id);

describe('buildAdminNavTree', () => {
    it('gives the platform admin every settings, account, log and link destination', () => {
        const tree = buildAdminNavTree({
            ...base,
            isSuperAdmin: true,
            canManageServiceNotices: true,
            hasRole: () => false,
            can: () => true,
        });

        expect(ids(tree, 'theme')).toEqual([
            'settings:global-config',
            'settings:master-data',
            'settings:general',
            'settings:topics',
            'settings:greeting',
            'settings:legal',
            'settings:smtp',
            'settings:service-notices',
            'settings:permissions',
        ]);
        expect(ids(tree, 'counselors')).toEqual([
            'users:platform-admins',
            'users:tenant-admins',
            'users:agency-admins',
            'users:counsellors',
            'users:advice-seekers',
            'users:statistics-readers',
        ]);
        expect(ids(tree, 'links')).toEqual(['links:tenants', 'links:counsellor']);
        expect(ids(tree, 'logs')).toContain('logs:inactive');
        expect(ids(tree, 'logs')).toContain('logs:addons');
    });

    // ORISO-Admin#1368: the inactivity log is open to Träger admins too, like the add-on log.
    it('lists the inactivity and add-on logs only for admins who may change the Träger', () => {
        const withTenantUpdate = (allowed: boolean) =>
            buildAdminNavTree({
                ...base,
                isSuperAdmin: false,
                hasRole: () => false,
                can: (action, resource) =>
                    allowed && action === PermissionAction.Update && resource === Resource.Tenant,
            });

        expect(ids(withTenantUpdate(true), 'logs')).toEqual(['logs:inactive', 'logs:addons']);
        expect(ids(withTenantUpdate(false), 'logs')).not.toContain('logs:addons');
        expect(ids(withTenantUpdate(false), 'logs')).not.toContain('logs:inactive');
    });

    it('offers an agency admin only what the pages would let them open', () => {
        const tree = buildAdminNavTree({
            ...base,
            shouldShowThemeSettings: false,
            isSuperAdmin: false,
            hasRole: (role) => [role].flat().includes(UserRole.AgencyAdmin),
            can: (action, resource) =>
                resource === Resource.Consultant ||
                (resource === Resource.LegalText && action === PermissionAction.Read),
        });

        // A single permitted tab stays in the tree so search still finds it
        // ("Datenschutz" → Rechtliches); the menu renders it as a plain link.
        expect(ids(tree, 'theme')).toEqual(['settings:legal']);
        expect(ids(tree, 'counselors')).toEqual(['users:counsellors']);
        expect(ids(tree, 'links')).toEqual(['links:tenants', 'links:counsellor']);
        expect(ids(tree, 'logs')).not.toContain('logs:inactive');
    });

    it('hides the inactive-account audit and the deletion log from a super admin without Update Tenant, like the sidebar', () => {
        const tree = buildAdminNavTree({
            ...base,
            isSuperAdmin: true,
            hasRole: () => false,
            can: (action, resource) => !(action === PermissionAction.Update && resource === Resource.Tenant),
        });

        expect(ids(tree, 'logs')).not.toContain('logs:inactive');
        expect(ids(tree, 'logs')).not.toContain('logs:deletions');
    });

    it('lets search reach the single settings tab an agency admin may open', () => {
        const tree = buildAdminNavTree({
            ...base,
            shouldShowThemeSettings: false,
            isSuperAdmin: false,
            hasRole: (role) => [role].flat().includes(UserRole.AgencyAdmin),
            can: (action, resource) => resource === Resource.LegalText && action === PermissionAction.Read,
        });

        // The single tab stays in the tree, so the app-wide search still finds it.
        expect(ids(tree, 'theme')).toEqual(['settings:legal']);
        expect(tree.theme[0].to).toBe(`${routePathNames.themeSettings}/legal`);
    });

    // ORISO-UserService#1666: only a platform admin manages Statistik-Leser·innen.
    it('keeps the Statistik-Leser list from a Träger admin even with every permission', () => {
        const tree = buildAdminNavTree({ ...base, isSuperAdmin: false, hasRole: () => true, can: () => true });

        expect(ids(tree, 'counselors')).not.toContain('users:statistics-readers');
    });

    it('returns empty lists for an admin without permissions', () => {
        const tree = buildAdminNavTree({ ...base, isSuperAdmin: false, hasRole: () => false, can: () => false });

        expect(Object.values(tree).every((list) => list.length === 0)).toBe(true);
    });
});
