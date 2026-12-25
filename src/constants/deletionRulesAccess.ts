import { UserRole } from '../enums/UserRole';
import type { HasRoleFn } from './caseHandoverAccess';

/**
 * ADR-049 D4: Träger and agency admins read the deletion rules, but cannot change them. They get a
 * settings tab of their own, because the global settings page is writable and for the platform admin
 * only, who has the card there.
 */
export const canReadDeletionRules = (isSuperAdmin: boolean, hasRole: HasRoleFn): boolean =>
    !isSuperAdmin &&
    hasRole([UserRole.TenantAdmin, UserRole.SingleTenantAdmin, UserRole.AgencyAdmin, UserRole.RestrictedAgencyAdmin]);
