import { PermissionAction } from '../enums/PermissionAction';
import { Resource } from '../enums/Resource';
import { UserRole } from '../enums/UserRole';

/** Shared predicate signatures for admin access checks (permissions + roles). */
export type CanFn = (action: PermissionAction | PermissionAction[], resource: Resource) => boolean;
export type HasRoleFn = (role: UserRole | UserRole[]) => boolean;

export const canReadCaseHandoverAdmin = (isSuperAdmin: boolean, can: CanFn): boolean =>
    isSuperAdmin || can(PermissionAction.Read, Resource.Consultant);

// Beratungsstellen-Admins (`restricted-agency-admin`, always paired with `user-admin`) are not
// excluded here: they administer consultants, so they get the same log views every other admin
// gets (ORISO-Admin#84). The UserService scopes both log queries to the agencies the admin is
// actually assigned to, so widening the menu does not widen the data.
// Supervision has the same rights as Fallübergaben, platform admin included (ORISO-Admin#1368,
// decision 3A): the UserService already lets the platform read it.
export const canSeeSupervisorLogs = (isSuperAdmin: boolean, can: CanFn): boolean =>
    canReadCaseHandoverAdmin(isSuperAdmin, can);

// Which case sharing model applied in which Beratungsstelle (ORISO-Frontend#2494). The endpoint
// checks the AgencyService authority SEARCH_AGENCIES, the same as the Beratungsstellen list
// (`GET /agencyadmin/agencies`), so the tab uses exactly the list's gate: `Agency.read`
// (adminNavItems, AdminSearch). The server narrows the entries to the caller's agencies.
export const canSeeCaseSharingLogsFor = (can: CanFn): boolean => can(PermissionAction.Read, Resource.Agency);

// The handover rules are Träger settings (FE#1725): writing them needs Träger write access.
// A BST admin (restricted-agency-admin + user-admin) has none and sees them read-only.
export const canEditCaseHandoverReasonPolicies = (isSuperAdmin: boolean, can: CanFn): boolean =>
    isSuperAdmin || can(PermissionAction.Update, Resource.Tenant);

// The deletion log shows who deleted which tenant, agency, admin or counsellor: platform admins
// only, mirroring the UserService (403 for every tenant-scoped role) and the inactive-account audit.
export const canSeeDeletionAuditLogsFor = (isSuperAdmin: boolean, can: CanFn): boolean =>
    isSuperAdmin && can(PermissionAction.Update, Resource.Tenant);

// The inactive-account audit: the platform admin and Träger admins (ORISO-Admin#1368). The UserService
// keeps a Träger admin to the accounts of their own Träger and answers 403 to Beratungsstellen-Admins.
// "May change the Träger" is the Träger-admin test the Add-ons section uses too. The sidebar and the
// mobile menu/search both use this one predicate so they cannot drift apart.
export const canSeeInactiveAuditLogsFor = (_isSuperAdmin: boolean, can: CanFn): boolean =>
    can(PermissionAction.Update, Resource.Tenant);

// The configuration log (ORISO-Admin#1368, ADR-049 D4): every admin reads the global settings and who changed
// them. This list is a deliberate subset of what the UserService authorizes (UserService#1941): it also lets
// restricted-consultant-admin and global-support-admin read the log, but neither can open the Admin on its own,
// and every admin bundle the Admin creates holds one of the roles below. Statistics readers, topic admins and
// consultants get 403, so they get no tab.
export const canSeeConfigurationLogsFor = (isSuperAdmin: boolean, hasRole: HasRoleFn): boolean =>
    isSuperAdmin ||
    hasRole([UserRole.UserAdmin, UserRole.TenantAdmin, UserRole.SingleTenantAdmin, UserRole.RestrictedAgencyAdmin]);

/** Whose rows a log shows: the platform's, one Träger's, or the admin's own Beratungsstellen. */
export type LogScopeKind = 'platform' | 'traeger' | 'agency';

// The server scopes every log by the caller; this only decides what the filter bar says about it
// (ORISO-Admin#1368, decision 2A): a Träger or Beratungsstellen-Admin sees the Träger filter locked.
export const logScopeKindFor = (isSuperAdmin: boolean, can: CanFn): LogScopeKind => {
    if (isSuperAdmin) return 'platform';
    return can(PermissionAction.Update, Resource.Tenant) ? 'traeger' : 'agency';
};
