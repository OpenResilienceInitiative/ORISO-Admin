import type { QueryClient } from '@tanstack/react-query';

// No API imports here: tenant save hooks use this, and they must not pull in the invite API
// module (and its runtime config) just to clear a cache.

export const INVITE_EMAIL_PREVIEW_KEY = 'invite-email-preview';

export interface InviteEmailPreviewKeyParams {
    templateId?: number | null;
    kind?: string | null;
    tenantId?: number | null;
    language?: string | null;
}

/** The one place the preview query key is built; the invalidation below reads the tenant from it. */
export const inviteEmailPreviewKey = (params: InviteEmailPreviewKeyParams) =>
    [
        INVITE_EMAIL_PREVIEW_KEY,
        params.templateId ?? null,
        params.kind ?? null,
        params.tenantId ?? null,
        params.language ?? null,
    ] as const;

const TENANT_ID_KEY_INDEX = 3;
const PLATFORM_TENANT_ID = 0;

/**
 * UserService keeps a Träger's mail branding up to 10 s (`email.branding.cache-ttl-seconds`, capped
 * at 10 by EmailBrandingResolver). A preview refetched inside that window can bring the old branding
 * back, so the previews are marked stale once more after it.
 */
const BACKEND_BRANDING_CACHE_MS = 10_000;
const AFTER_BACKEND_CACHE_MS = BACKEND_BRANDING_CACHE_MS + 500;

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
    const filters = {
        queryKey: [INVITE_EMAIL_PREVIEW_KEY],
        predicate:
            savedTenantId === PLATFORM_TENANT_ID
                ? undefined
                : (query: { queryKey: readonly unknown[] }) => query.queryKey[TENANT_ID_KEY_INDEX] === savedTenantId,
    };
    // A fetch still running may carry the old branding. Invalidating keeps a running first fetch (a
    // query without data), so it is cancelled first and the preview on screen asks again.
    const invalidate = () => {
        // Marked stale at once, so callers see it right after the save; the refetch follows.
        queryClient.invalidateQueries({ ...filters, refetchType: 'none' }).catch(() => undefined);
        queryClient
            .cancelQueries(filters)
            .then(() => queryClient.invalidateQueries(filters))
            .catch(() => undefined);
    };
    invalidate();
    window.setTimeout(invalidate, AFTER_BACKEND_CACHE_MS);
};
