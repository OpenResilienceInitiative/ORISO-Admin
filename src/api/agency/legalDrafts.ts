import { agencyEndpointBase } from '../../appConfig';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';

export type AgencyLegalDraftKind = 'DPP' | 'IMPRINT';

export interface AgencyLegalDraft {
    kind: AgencyLegalDraftKind;
    content: Record<string, string>;
    consentText: Record<string, string>;
    revision: string;
    savedAt: string;
    /** The Träger template this draft was adopted from; its consent sentence is published with it. */
    originProposalId?: number | null;
    /** Fachbereiche (topic ids) whose own text publishing this draft replaces (#1724). */
    replaceTopicIds?: number[];
}

export interface AgencyLegalDraftPublication {
    /** Fachbereiche (topic ids) that left their own text and inherit the agency text again. */
    releasedTopicIds: number[];
}

export interface SaveAgencyLegalDraft {
    content: Record<string, string>;
    consentText?: Record<string, string>;
    revision?: string;
}

const legalDraftUrl = (agencyId: number, kind: AgencyLegalDraftKind) =>
    `${agencyEndpointBase}/${agencyId}/legal-drafts/${kind}`;

const hasErrorCode = (error: unknown, errorCode: string) => error instanceof Error && error.message === errorCode;

export const isAgencyLegalDraftConflict = (error: unknown) => hasErrorCode(error, FETCH_ERRORS.CONFLICT);

export const getAgencyLegalDraft = async (
    agencyId: number,
    kind: AgencyLegalDraftKind,
): Promise<AgencyLegalDraft | null> => {
    try {
        return (await fetchData({
            url: legalDraftUrl(agencyId, kind),
            method: FETCH_METHODS.GET,
            skipAuth: false,
            responseHandling: [FETCH_ERRORS.NO_MATCH, FETCH_ERRORS.CATCH_ALL_SILENT],
        })) as AgencyLegalDraft;
    } catch (error) {
        if (hasErrorCode(error, FETCH_ERRORS.NO_MATCH)) {
            return null;
        }
        throw error;
    }
};

export const putAgencyLegalDraft = (agencyId: number, kind: AgencyLegalDraftKind, draft: SaveAgencyLegalDraft) =>
    fetchData({
        url: legalDraftUrl(agencyId, kind),
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify(draft),
        responseHandling: [
            FETCH_ERRORS.CONFLICT,
            FETCH_ERRORS.NO_MATCH,
            FETCH_ERRORS.CATCH_ALL_SILENT,
            FETCH_SUCCESS.CONTENT,
        ],
    }) as Promise<AgencyLegalDraft>;

export const deleteAgencyLegalDraft = async (
    agencyId: number,
    kind: AgencyLegalDraftKind,
    revision: string,
): Promise<void> => {
    await fetchData({
        url: `${legalDraftUrl(agencyId, kind)}?revision=${encodeURIComponent(revision)}`,
        method: FETCH_METHODS.DELETE,
        skipAuth: false,
        responseHandling: [FETCH_ERRORS.CONFLICT, FETCH_ERRORS.NO_MATCH, FETCH_ERRORS.CATCH_ALL_SILENT],
    });
};

/**
 * Publishes one exact saved draft revision in one server transaction (#1724): the agency text,
 * the template's consent sentence where the draft came from one, the replacement of the
 * Fachbereich texts chosen at adoption, the version record and the draft's deletion.
 * `CONFLICT` = the revision is stale or the draft is gone.
 */
export const publishAgencyLegalDraft = (agencyId: number, kind: AgencyLegalDraftKind, revision: string) =>
    // SAFETY: with FETCH_SUCCESS.CONTENT fetchData resolves to the parsed body, which the publish
    // endpoint defines as AgencyLegalDraftPublication (api/agencyadminservice.yaml); errors reject.
    fetchData({
        url: `${legalDraftUrl(agencyId, kind)}/publish`,
        method: FETCH_METHODS.POST,
        skipAuth: false,
        bodyData: JSON.stringify({ revision }),
        responseHandling: [
            FETCH_ERRORS.CONFLICT,
            FETCH_ERRORS.NO_MATCH,
            FETCH_ERRORS.CATCH_ALL_SILENT,
            FETCH_SUCCESS.CONTENT,
        ],
    }) as Promise<AgencyLegalDraftPublication>;
