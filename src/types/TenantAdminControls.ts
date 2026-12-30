import { PermissionToggleVisibility } from './PermissionToggleVisibility';
import type {
    CaseHandoverPolicies,
    CalendarPolicies,
    CaseSharingPolicies,
    InternalGroupChatPolicies,
    PolicyValue,
} from './permissionPolicy';

export type TenantAdminControls = {
    permissionsPageEnabled?: boolean | null;
    allowedPermissionToggles?: PermissionToggleVisibility & {
        appearance?: boolean | null;
    };
    /** Per-feature flags an upper role locks on for lower roles (enforced-on). See ADR-013. */
    enforcedPermissionToggles?: PermissionToggleVisibility & {
        appearance?: boolean | null;
    };
    permissionPolicies?: Record<string, PolicyValue<boolean>>;
    /** Platform preset for internal group chats (ORISO-TenantService#321). */
    internalGroupChat?: InternalGroupChatPolicies;
    /** Platform preset for the counsellor calendar (ADR-032, ORISO-TenantService#365). */
    calendar?: CalendarPolicies;
    /** Platform preset for case sharing (ORISO-TenantService#374). */
    caseHandoverPolicies?: CaseHandoverPolicies;
    caseSharing?: CaseSharingPolicies;
};
