import { dpaConfirmationsEndpoint } from '../../appConfig';
import { withUtcInstants } from '../../utils/backendInstant';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';

export type DpaConfirmationState = 'SENT' | 'PENDING' | 'HELD_ADDRESS_CHANGED' | 'HELD_DELIVERY_UNCLEAR';

/**
 * The mail that tells a Träger's administrator that the forwarded contract documents were confirmed
 * (ORISO-Admin#1624). A Träger whose administrator signed directly has none.
 */
export interface DpaConfirmation {
    id: number;
    tenantId: number;
    state: DpaConfirmationState;
    recipientEmail: string;
    sentAt?: string | null;
}

export { dpaConfirmationsEndpoint };

// Every failure reaches the caller as the raw Response, except a 401: that one refreshes the token.
const LOCAL_FAILURES = [FETCH_ERRORS.FORBIDDEN_WITH_RESPONSE, FETCH_ERRORS.CATCH_ALL_SILENT];

/** Platform admin only. Rejects locally, also on 403: an older UserService does not know the path. */
export const listDpaConfirmations = async (tenantIds: number[]): Promise<DpaConfirmation[]> =>
    withUtcInstants(
        await fetchData({
            url: `${dpaConfirmationsEndpoint}?tenant_ids=${tenantIds.join(',')}`,
            method: FETCH_METHODS.GET,
            skipAuth: false,
            responseHandling: LOCAL_FAILURES,
        }),
    );

/** Sends a held confirmation; without an address the recorded one is used. Rejects with the raw Response. */
export const sendDpaConfirmation = async (id: number, recipientEmail?: string): Promise<DpaConfirmation> =>
    withUtcInstants(
        await fetchData({
            url: `${dpaConfirmationsEndpoint}/${id}/send`,
            method: FETCH_METHODS.POST,
            skipAuth: false,
            responseHandling: [...LOCAL_FAILURES, FETCH_SUCCESS.CONTENT],
            bodyData: JSON.stringify({ recipientEmail }),
        }),
    );
