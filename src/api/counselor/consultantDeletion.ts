import { counselorEndpoint } from '../../appConfig';
import type { ConsultantDeletionPreview, ConsultantDeletionRequest } from '../../types/ConsultantDeletion';
import { FETCH_ERRORS, FETCH_METHODS, fetchData } from '../fetchData';

const deletionUrl = (consultantId: string) => `${counselorEndpoint}/${encodeURIComponent(consultantId)}/deletion`;

/** Every refusal reaches the dialog as a Response, so it can say what happened itself. */
const RESPONSE_HANDLING = [FETCH_ERRORS.FORBIDDEN_WITH_RESPONSE, FETCH_ERRORS.CATCH_ALL_SILENT];

/** What the delete dialog has to ask: the circles the counsellor leads and who can take them over. */
export const getConsultantDeletionPreview = (
    consultantId: string,
    signal?: AbortSignal,
): Promise<ConsultantDeletionPreview> =>
    fetchData({
        url: deletionUrl(consultantId),
        method: FETCH_METHODS.GET,
        responseHandling: RESPONSE_HANDLING,
        signal,
    });

/** Deletes the account at once. Unlike the former DELETE there is no waiting period and no way back. */
export const deleteConsultantNow = (consultantId: string, request: ConsultantDeletionRequest): Promise<Response> =>
    fetchData({
        url: deletionUrl(consultantId),
        method: FETCH_METHODS.POST,
        bodyData: JSON.stringify(request),
        responseHandling: RESPONSE_HANDLING,
        // Handing over a circle moves its chat room on the chat server first.
        timeout: 120_000,
    });
