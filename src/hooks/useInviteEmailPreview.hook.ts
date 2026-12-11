import { type QueryClient, useQuery } from '@tanstack/react-query';
import {
    getInviteEmailPreview,
    type InviteEmailPreviewDTO,
    type InviteEmailPreviewParams,
} from '../api/accountInvites/accountInvites';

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

/**
 * Loads the branded invite mail exactly as the dispatcher renders it (ORISO-UserService#914).
 *
 * The endpoint is a pure render — no state changes, no mail is sent — so the result is cached for
 * a minute and not refetched on window focus. Errors surface to the caller (the preview panel
 * shows an inline error with a retry) instead of the global toast.
 */
export const useInviteEmailPreview = (params: InviteEmailPreviewParams = {}, enabled = true) =>
    useQuery<InviteEmailPreviewDTO>({
        queryKey: [
            INVITE_EMAIL_PREVIEW_KEY,
            params.templateId ?? null,
            params.kind ?? null,
            params.tenantId ?? null,
            params.language ?? null,
        ],
        queryFn: () => getInviteEmailPreview(params),
        enabled,
        retry: false,
        staleTime: 60_000,
        refetchOnWindowFocus: false,
    });
