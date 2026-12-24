import { tenantAdminEndpoint } from '../../../../appConfig';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../../../../api/fetchData';
import type { DpiaPublicationStatus, DpiaTextMap } from '../utils/dpiaSections';

/** The DSFA free texts of the platform, as the editor uses them. */
export interface DpiaTextDocument {
    /** Operator free texts keyed by section id (see `dpiaSections.ts`); a pending draft wins. */
    texts: DpiaTextMap;
    /** Publication status per section id; a missing entry means DRAFT. */
    statusBySection: Record<string, DpiaPublicationStatus>;
}

export interface DpiaTextGateway {
    load(): Promise<DpiaTextDocument>;
    /**
     * publish=true makes every section in `texts` public; an empty one is removed.
     * publish=false stores drafts: the public text stays as it is, and only sections that differ
     * from it count as DRAFT.
     */
    save(texts: DpiaTextMap, publish: boolean): Promise<DpiaTextDocument>;
}

interface DpiaSectionText {
    section: string;
    text?: string;
    status?: DpiaPublicationStatus;
}

// A service without the free texts answers without `sections`. It would ignore them on PUT and
// replace the whole master data record with nothing, so that must count as a failed load.
const toDocument = ({ sections }: { sections?: DpiaSectionText[] }): DpiaTextDocument => {
    if (!sections) throw new Error('This TenantService does not store DPIA free texts');
    return {
        texts: Object.fromEntries(sections.map(({ section, text }) => [section, text ?? ''])),
        statusBySection: Object.fromEntries(sections.map(({ section, status }) => [section, status ?? 'DRAFT'])),
    };
};

// Failures are reported by the editor itself, with a retry, so the generic toast stays quiet.
const url = `${tenantAdminEndpoint}/dpia`;

/** `GET | PUT /tenantadmin/dpia` (superadmin only). */
export const dpiaTextGateway: DpiaTextGateway = {
    load: async () =>
        toDocument(
            await fetchData({
                url,
                method: FETCH_METHODS.GET,
                skipAuth: false,
                responseHandling: [FETCH_ERRORS.FORBIDDEN_SILENT, FETCH_ERRORS.CATCH_ALL_SILENT],
            }),
        ),
    save: async (texts, publish) => {
        const status: DpiaPublicationStatus = publish ? 'PUBLISHED' : 'DRAFT';
        const sections = Object.entries(texts).map(([section, text]) => ({ section, text, status }));
        return toDocument(
            await fetchData({
                url,
                method: FETCH_METHODS.PUT,
                skipAuth: false,
                bodyData: JSON.stringify({ sections }),
                responseHandling: [FETCH_SUCCESS.CONTENT, FETCH_ERRORS.FORBIDDEN_SILENT, FETCH_ERRORS.CATCH_ALL_SILENT],
            }),
        );
    },
};
