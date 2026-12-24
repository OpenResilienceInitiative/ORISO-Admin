import { journeysEndpoint } from '../../appConfig';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';
import { DEFAULT_REGISTRATION_ENTRY, type Journey } from '../../components/Journeys/journey';
import type { JourneyLayer } from '../../components/Journeys/journeyEditing';
import {
    JourneyConflictError,
    JourneyRejectedError,
    type JourneyStore,
    type StoredJourney,
    type StoredEntry,
    type StoredLayer,
} from '../../components/Journeys/journeyStore';

/** UserService answers (ORISO-UserService#1689). */
interface JourneyEntryDTO {
    journeyId: string;
    version: number;
    journey: Journey;
}

interface LayerEntryDTO {
    journeyId: string;
    version: number;
    phases: JourneyLayer['phases'];
}

const PATH_OF_LEVEL = { tenant: 'tenants', agency: 'agencies' } as const;

/** 409 and 400 come back as the raw response; everything else is the usual transport error. */
const rethrow = async (error: unknown): Promise<never> => {
    if (error instanceof Response) {
        const body = await error.json().catch(() => ({}));
        if (error.status === 409) throw new JourneyConflictError(Number(body.currentVersion ?? -1));
        if (error.status === 400) throw new JourneyRejectedError(String(body.error ?? ''));
        // The journey is gone (the platform deleted it meanwhile): reload, as after a conflict.
        if (error.status === 404) throw new JourneyConflictError(-1);
    }
    throw error;
};

const call = async (url: string, method: string, body?: unknown) => {
    try {
        return await fetchData({
            url,
            method,
            skipAuth: false,
            ...(body === undefined ? {} : { bodyData: JSON.stringify(body) }),
            // A 403 is shown on the tiles ("not loaded"), never as a jump to the access-denied page.
            responseHandling: [
                FETCH_ERRORS.FORBIDDEN,
                FETCH_ERRORS.CONFLICT_WITH_RESPONSE,
                FETCH_ERRORS.BAD_REQUEST_WITH_RESPONSE,
                // Every failure is said where it happens (tile, dialog); no extra toast.
                FETCH_ERRORS.CATCH_ALL_SILENT,
            ],
        });
    } catch (error) {
        return rethrow(error);
    }
};

const ENTRY_PATH = `${journeysEndpoint}/registration-entry`;

const toJourney = (entry: JourneyEntryDTO): StoredJourney => ({ journey: entry.journey, version: entry.version });

/** The real store. Pass it to the Journeys section where the page mounts it (ORISO-Admin#1571). */
export const httpJourneyStore: JourneyStore = {
    loadPlatform: async () => {
        // fetchData parses GET answers itself.
        const entries = await call(`${journeysEndpoint}/platform`, FETCH_METHODS.GET);
        // An empty answer (204) means nothing stored.
        return Array.isArray(entries) ? (entries as JourneyEntryDTO[]).map(toJourney) : [];
    },
    savePlatform: async (journey, version) => {
        const response = await call(
            `${journeysEndpoint}/platform/${encodeURIComponent(journey.id)}`,
            FETCH_METHODS.PUT,
            { version, journey },
        );
        return toJourney(await response.json());
    },
    deletePlatform: async (journeyId, version) => {
        await call(
            `${journeysEndpoint}/platform/${encodeURIComponent(journeyId)}?version=${version}`,
            FETCH_METHODS.DELETE,
        );
    },
    loadLayers: async (level, ownerId) => {
        const answer = await call(
            `${journeysEndpoint}/${PATH_OF_LEVEL[level]}/${encodeURIComponent(ownerId)}/layers`,
            FETCH_METHODS.GET,
        );
        const entries: LayerEntryDTO[] = Array.isArray(answer) ? answer : [];
        return entries.map(
            (entry): StoredLayer => ({
                layer: { journeyId: entry.journeyId, level, ownerId, phases: entry.phases },
                version: entry.version,
            }),
        );
    },
    saveLayer: async (layer, version) => {
        const response = await call(
            `${journeysEndpoint}/${PATH_OF_LEVEL[layer.level]}/${encodeURIComponent(
                layer.ownerId,
            )}/layers/${encodeURIComponent(layer.journeyId)}`,
            FETCH_METHODS.PUT,
            { version, phases: layer.phases },
        );
        if (response.status === 204) return undefined;
        const entry = (await response.json()) as LayerEntryDTO;
        return { layer: { ...layer, phases: entry.phases }, version: entry.version };
    },
    loadEntry: async () => {
        const answer: StoredEntry | undefined = await call(ENTRY_PATH, FETCH_METHODS.GET);
        return answer?.entry ? answer : { version: 0, entry: DEFAULT_REGISTRATION_ENTRY };
    },
    saveEntry: async (entry, version) => {
        const response = await call(ENTRY_PATH, FETCH_METHODS.PUT, { version, entry });
        const stored: StoredEntry = await response.json();
        return stored;
    },
};

export interface UploadedJourneyImage {
    id: string;
    contentType: string;
    width?: number;
    height?: number;
}

export type JourneyImageRefusal = 'type' | 'size' | 'other';

const REFUSALS = new Map<string, JourneyImageRefusal>([
    ['image type not allowed', 'type'],
    ['image too large', 'size'],
]);

/** The server refused an upload; `refusal` is what its message names. */
export class JourneyImageRejectedError extends Error {
    readonly refusal: JourneyImageRefusal;

    constructor(readonly reason: string) {
        super('JOURNEY_IMAGE_REJECTED');
        this.name = 'JourneyImageRejectedError';
        this.refusal = REFUSALS.get(reason) ?? 'other';
    }
}

export const uploadJourneyImage = async (file: Blob, fileName: string): Promise<UploadedJourneyImage> => {
    const body = new FormData();
    body.append('file', file, fileName);
    try {
        const stored: UploadedJourneyImage = await fetchData({
            url: `${journeysEndpoint}/images`,
            method: FETCH_METHODS.POST,
            skipAuth: false,
            bodyData: body,
            responseHandling: [
                FETCH_ERRORS.FORBIDDEN,
                FETCH_ERRORS.BAD_REQUEST_WITH_RESPONSE,
                FETCH_ERRORS.CATCH_ALL_SILENT,
                FETCH_SUCCESS.CONTENT,
            ],
        });
        return stored;
    } catch (error) {
        if (error instanceof Response && error.status === 400) {
            const answer = await error.json().catch(() => ({}));
            throw new JourneyImageRejectedError(String(answer.error ?? answer.message ?? ''));
        }
        throw error;
    }
};
