import { describe, expect, it } from 'vite-plus/test';
import { PermissionAction } from '../enums/PermissionAction';
import { Resource } from '../enums/Resource';
import { UserRole } from '../enums/UserRole';
import {
    canEditCaseHandoverReasonPolicies,
    canReadCaseHandoverAdmin,
    canSeeCaseSharingLogsFor,
    canSeeConfigurationLogsFor,
    canSeeDeletionAuditLogsFor,
    canSeeInactiveAuditLogsFor,
    canSeeSupervisorLogs,
    logScopeKindFor,
} from './caseHandoverAccess';

const canReadConsultant = (action: PermissionAction | PermissionAction[], resource: Resource) =>
    action === PermissionAction.Read && resource === Resource.Consultant;

describe('canSeeSupervisorLogs', () => {
    it('allows every admin with consultant read access', () => {
        expect(canSeeSupervisorLogs(false, canReadConsultant)).toBe(true);
    });

    it('includes Beratungsstellen-Admins, who hold consultant read through `user-admin`', () => {
        // `restricted-agency-admin` is always paired with `user-admin` (see the UserService's
        // CreateAdminService), so consultant read is what decides — not the agency-scoped role.
        expect(canSeeSupervisorLogs(false, canReadConsultant)).toBe(true);
    });

    // ORISO-Admin#1368 (decision 3A): Supervision has the same rights as Fallübergaben, platform admin included.
    it('allows the platform admin too, like the case-handover log', () => {
        expect(canSeeSupervisorLogs(true, () => false)).toBe(true);
        expect(canSeeSupervisorLogs(true, canReadConsultant)).toBe(canReadCaseHandoverAdmin(true, canReadConsultant));
    });

    it('denies admins without consultant read', () => {
        expect(canSeeSupervisorLogs(false, () => false)).toBe(false);
    });
});

describe('canReadCaseHandoverAdmin', () => {
    it('allows super admins regardless of consultant permissions', () => {
        expect(canReadCaseHandoverAdmin(true, () => false)).toBe(true);
    });

    it('allows every consultant reader, Beratungsstellen-Admins included', () => {
        expect(canReadCaseHandoverAdmin(false, canReadConsultant)).toBe(true);
        expect(canReadCaseHandoverAdmin(false, () => false)).toBe(false);
    });
});

describe('canEditCaseHandoverReasonPolicies', () => {
    // The rules are Träger settings (FE#1725): Träger write access decides, not consultant admin.
    it('allows super admins and Träger updaters, not consultant updaters alone (BST admins)', () => {
        const canUpdate = (target: Resource) => (action: PermissionAction | PermissionAction[], resource: Resource) =>
            action === PermissionAction.Update && resource === target;

        expect(canEditCaseHandoverReasonPolicies(true, () => false)).toBe(true);
        expect(canEditCaseHandoverReasonPolicies(false, canUpdate(Resource.Tenant))).toBe(true);
        expect(canEditCaseHandoverReasonPolicies(false, canUpdate(Resource.Consultant))).toBe(false);
        expect(canEditCaseHandoverReasonPolicies(false, () => false)).toBe(false);
    });
});

describe('canSeeDeletionAuditLogsFor', () => {
    const canUpdateTenant = (action: PermissionAction | PermissionAction[], resource: Resource) =>
        action === PermissionAction.Update && resource === Resource.Tenant;

    it('is for platform admins that may update tenants, like the inactive-account audit', () => {
        expect(canSeeDeletionAuditLogsFor(true, canUpdateTenant)).toBe(true);
    });

    it('denies every admin below platform level, whatever else they may read', () => {
        expect(canSeeDeletionAuditLogsFor(false, canUpdateTenant)).toBe(false);
        expect(canSeeDeletionAuditLogsFor(false, canReadConsultant)).toBe(false);
        expect(canSeeDeletionAuditLogsFor(true, () => false)).toBe(false);
    });
});

describe('canSeeCaseSharingLogsFor', () => {
    const canUpdateAgency = (action: PermissionAction | PermissionAction[], resource: Resource) =>
        action === PermissionAction.Update && resource === Resource.Agency;
    const canReadAgency = (action: PermissionAction | PermissionAction[], resource: Resource) =>
        action === PermissionAction.Read && resource === Resource.Agency;

    it('follows the Beratungsstellen list gate (Agency.read, backed by SEARCH_AGENCIES)', () => {
        expect(canSeeCaseSharingLogsFor(canReadAgency)).toBe(true);
    });

    it('denies admins who cannot read Beratungsstellen, whatever else they may do', () => {
        expect(canSeeCaseSharingLogsFor(canUpdateAgency)).toBe(false);
        expect(canSeeCaseSharingLogsFor(canReadConsultant)).toBe(false);
        expect(canSeeCaseSharingLogsFor(() => false)).toBe(false);
    });
});

const canUpdateTenantOnly = (action: PermissionAction | PermissionAction[], resource: Resource) =>
    action === PermissionAction.Update && resource === Resource.Tenant;

describe('canSeeInactiveAuditLogsFor', () => {
    // ORISO-Admin#1368: the UserService opens the inactivity log to Träger admins, scoped to their Träger.
    it('allows the platform admin and Träger admins (Träger write access)', () => {
        expect(canSeeInactiveAuditLogsFor(true, canUpdateTenantOnly)).toBe(true);
        expect(canSeeInactiveAuditLogsFor(false, canUpdateTenantOnly)).toBe(true);
    });

    it('denies Beratungsstellen-Admins, who read consultants but cannot change the Träger', () => {
        expect(canSeeInactiveAuditLogsFor(false, canReadConsultant)).toBe(false);
        expect(canSeeInactiveAuditLogsFor(false, () => false)).toBe(false);
    });
});

describe('logScopeKindFor', () => {
    it('reads the platform admin, the Träger admin and the Beratungsstellen-Admin apart', () => {
        expect(logScopeKindFor(true, canUpdateTenantOnly)).toBe('platform');
        expect(logScopeKindFor(false, canUpdateTenantOnly)).toBe('traeger');
        expect(logScopeKindFor(false, canReadConsultant)).toBe('agency');
    });
});

describe('canSeeConfigurationLogsFor', () => {
    const roles =
        (...held: UserRole[]) =>
        (role: UserRole | UserRole[]) =>
            (Array.isArray(role) ? role : [role]).some((one) => held.includes(one));

    // ADR-049 D4, UserService#1941: every admin role reads the global settings and their history. The UI list is a
    // deliberate subset of the backend's: restricted-consultant-admin and global-support-admin may also read the
    // log, but cannot open the Admin on their own.
    it('allows the platform admin, Träger admins and Beratungsstellen-Admins (the admin bundles the Admin creates)', () => {
        expect(canSeeConfigurationLogsFor(true, roles())).toBe(true);
        expect(canSeeConfigurationLogsFor(false, roles(UserRole.TenantAdmin))).toBe(true);
        expect(canSeeConfigurationLogsFor(false, roles(UserRole.SingleTenantAdmin))).toBe(true);
        expect(canSeeConfigurationLogsFor(false, roles(UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin))).toBe(true);
    });

    it('denies statistics readers, topic admins and consultants, whom the UserService answers with 403', () => {
        expect(canSeeConfigurationLogsFor(false, roles(UserRole.StatisticsReader))).toBe(false);
        expect(canSeeConfigurationLogsFor(false, roles(UserRole.TopicAdmin))).toBe(false);
        expect(canSeeConfigurationLogsFor(false, roles(UserRole.Consultant))).toBe(false);
    });
});
