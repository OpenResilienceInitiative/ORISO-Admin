import { agencyEndpointBase } from '../../appConfig';
import { FETCH_ERRORS, FETCH_METHODS, fetchData } from '../fetchData';

/**
 * Discards the pending draft of a Fachbereich's (agency × topic) own privacy policy or imprint
 * (#1724). The published text, its status and its version history stay untouched; the backend
 * answers 204 also when no draft was pending.
 */
export const discardDepartmentLegalDraft = async (
    agencyId: number,
    topicId: number,
    documentType: 'privacy' | 'imprint',
): Promise<void> => {
    await fetchData({
        url: `${agencyEndpointBase}/${agencyId}/topics/${topicId}/${
            documentType === 'privacy' ? 'dpp' : 'imprint'
        }/draft`,
        method: FETCH_METHODS.DELETE,
        skipAuth: false,
        responseHandling: [FETCH_ERRORS.CATCH_ALL],
    });
};
