import type { QueryClient } from '@tanstack/react-query';

// No API imports here: tenant save hooks use this, and they must not pull in the invite API
// module (and its runtime config) just to clear a cache.

export const INVITE_EMAIL_PREVIEW_KEY = 'invite-email-preview';

/** Position of the tenant id in the preview query key below. */
const TENANT_ID_KEY_INDEX = 3;
const PLATFORM_TENANT_ID = 0;

/**
 * Marks the cached invite-mail previews of one Träger stale after its name, logo or colours were
 * saved (ORISO-Frontend#2926). The platform's design is every Träger's fallback, so a platform save
 * marks all of them stale.
 */
export const invalidateInviteEmailPreviews = (
    queryClient: QueryClient,
    tenantId: number | string | null | undefined,
) => {
    const savedTenantId = Number(tenantId);
    if (tenantId == null || tenantId === '' || Number.isNaN(savedTenantId)) {
        return;
    }
    queryClient.invalidateQueries({
        queryKey: [INVITE_EMAIL_PREVIEW_KEY],
        predicate:
            savedTenantId === PLATFORM_TENANT_ID
                ? undefined
                : (query) => query.queryKey[TENANT_ID_KEY_INDEX] === savedTenantId,
    });
};
