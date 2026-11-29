/* eslint-disable max-classes-per-file -- the two errors of the store port belong together */
import type { Journey, JourneyLevel } from './journey';
import type { JourneyLayer } from './journeyEditing';
import { isDraftId, issueDraftIds } from './ids';

/**
 * Where journeys live (ORISO-Admin#1571). The section talks to this port only; the HTTP adapter
 * (`src/api/journeys`) talks to UserService (ORISO-UserService#1689), the memory one serves stories
 * and tests. Every write names the version it read (0 for something new); a different stored
 * version rejects with `JourneyConflictError`, so two admins never silently overwrite each other.
 */
export interface StoredJourney {
    journey: Journey;
    version: number;
}

export interface StoredLayer {
    layer: JourneyLayer;
    version: number;
}

export interface JourneyStore {
    loadPlatform(): Promise<StoredJourney[]>;
    savePlatform(journey: Journey, version: number): Promise<StoredJourney>;
    deletePlatform(journeyId: string, version: number): Promise<void>;
    loadLayers(level: Exclude<JourneyLevel, 'platform'>, ownerId: string): Promise<StoredLayer[]>;
    /** Resolves `undefined` when the layer is empty and was removed. */
    saveLayer(layer: JourneyLayer, version: number): Promise<StoredLayer | undefined>;
}

/** Someone saved after this admin loaded: reload, then edit again. */
export class JourneyConflictError extends Error {
    constructor(readonly currentVersion: number) {
        super('JOURNEY_CHANGED');
        this.name = 'JourneyConflictError';
    }
}

/** The server refused a journey against its rules; `reason` is its message, for the log only. */
export class JourneyRejectedError extends Error {
    constructor(readonly reason: string) {
        super('JOURNEY_REJECTED');
        this.name = 'JourneyRejectedError';
    }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What a save already wrote before it was interrupted. Saving again from the same loaded state
 * with the same progress skips those writes, so a second try neither conflicts with the first
 * one's own versions nor creates a new journey twice.
 */
export interface SaveProgress {
    /** By the id the editor sent (a draft id for a new journey). */
    journeys: Map<string, { sent: Journey; stored: StoredJourney }>;
    deleted: Set<string>;
    /** By journey id; `stored` is undefined once the layer was removed. */
    layers: Map<string, { sent: JourneyLayer['phases']; stored: StoredLayer | undefined }>;
}

export const newSaveProgress = (): SaveProgress => ({ journeys: new Map(), deleted: new Set(), layers: new Map() });

/** What only one platform journey may hold: a registration topic, a link address. */
const claimsOf = (journey: Journey): string[] => [
    ...journey.routes.registration.map((topicId) => `topic:${topicId}`),
    ...journey.routes.links.flatMap((link) => (link.slug ? [`slug:${link.slug}`] : [])),
];

/**
 * Saves what changed between what was loaded and what the editor applies: new and changed
 * journeys, and deletes the removed ones, each with the version it was loaded at. Returns the
 * stored state; the first failure stops the run (what was saved before it stays saved, and is
 * remembered in `progress` for the next try).
 *
 * UserService checks every journey against the others as stored at that moment, so the order
 * matters: journeys that only give something up go first, then the deletes, then the journeys that
 * take a topic or a link address another one held. Two journeys that swap cannot be saved this way.
 */
export const savePlatformChanges = async (
    store: JourneyStore,
    loaded: StoredJourney[],
    next: Journey[],
    progress: SaveProgress = newSaveProgress(),
): Promise<StoredJourney[]> => {
    const versionOf = new Map(loaded.map((entry) => [entry.journey.id, entry]));
    const holders = new Map<string, Set<string>>();
    loaded.forEach((entry) =>
        claimsOf(entry.journey).forEach((claim) => {
            holders.set(claim, (holders.get(claim) ?? new Set()).add(entry.journey.id));
        }),
    );
    const takes = (journey: Journey) =>
        claimsOf(journey).some((claim) => [...(holders.get(claim) ?? [])].some((holder) => holder !== journey.id));

    const results = new Map<string, StoredJourney>();
    const write = async (journey: Journey) => {
        const before = versionOf.get(journey.id);
        const done = progress.journeys.get(journey.id);
        if (done && same(done.sent, journey)) return done.stored;
        if (!done && before && same(before.journey, journey)) return before;
        // Created by an earlier try and edited since: the server knows it under another id by now.
        if (done && isDraftId(journey.id)) throw new JourneyConflictError(done.stored.version);
        const stored = await store.savePlatform(journey, done?.stored.version ?? before?.version ?? 0);
        progress.journeys.set(journey.id, { sent: journey, stored });
        return stored;
    };

    // eslint-disable-next-line no-restricted-syntax -- one request after the other, on purpose
    for (const journey of next.filter((candidate) => !takes(candidate))) {
        // eslint-disable-next-line no-await-in-loop -- a failure must stop the rest
        results.set(journey.id, await write(journey));
    }
    const kept = new Set(next.map((journey) => journey.id));
    // eslint-disable-next-line no-restricted-syntax -- see above
    for (const entry of loaded) {
        if (!kept.has(entry.journey.id) && !progress.deleted.has(entry.journey.id)) {
            // eslint-disable-next-line no-await-in-loop -- see above
            await store.deletePlatform(entry.journey.id, entry.version);
            progress.deleted.add(entry.journey.id);
        }
    }
    // eslint-disable-next-line no-restricted-syntax -- see above
    for (const journey of next.filter(takes)) {
        // eslint-disable-next-line no-await-in-loop -- see above
        results.set(journey.id, await write(journey));
    }
    return next.map((journey) => results.get(journey.id) as StoredJourney);
};

/** Saves the layers of one owner: changed ones are written, ones gone empty are removed. */
export const saveLayerChanges = async (
    store: JourneyStore,
    loaded: StoredLayer[],
    next: JourneyLayer[],
    progress: SaveProgress = newSaveProgress(),
): Promise<StoredLayer[]> => {
    const byJourney = new Map(loaded.map((entry) => [entry.layer.journeyId, entry]));
    const result: StoredLayer[] = [];
    const touched = new Set<string>();
    // eslint-disable-next-line no-restricted-syntax -- one request after the other, on purpose
    for (const layer of next) {
        touched.add(layer.journeyId);
        const before = byJourney.get(layer.journeyId);
        const done = progress.layers.get(layer.journeyId);
        if (done && same(done.sent, layer.phases)) {
            if (done.stored) result.push(done.stored);
        } else if (!done && before && same(before.layer.phases, layer.phases)) {
            result.push(before);
        } else {
            const version = done ? done.stored?.version ?? 0 : before?.version ?? 0;
            // eslint-disable-next-line no-await-in-loop -- a failure must stop the rest
            const saved = await store.saveLayer(layer, version);
            progress.layers.set(layer.journeyId, { sent: layer.phases, stored: saved });
            if (saved) result.push(saved);
        }
    }
    // eslint-disable-next-line no-restricted-syntax -- see above
    for (const entry of loaded) {
        const done = progress.layers.get(entry.layer.journeyId);
        const removed = done !== undefined && done.stored === undefined;
        if (!touched.has(entry.layer.journeyId) && !removed) {
            // eslint-disable-next-line no-await-in-loop -- see above
            await store.saveLayer({ ...entry.layer, phases: {} }, done?.stored?.version ?? entry.version);
            progress.layers.set(entry.layer.journeyId, { sent: {}, stored: undefined });
        }
    }
    return result;
};

/** A store in memory with the same version and id rules as the server; for stories and tests. */
export const memoryJourneyStore = (initial: Journey[] = [], layers: JourneyLayer[] = []): JourneyStore => {
    const journeys = new Map<string, StoredJourney>(
        initial.map((journey) => [journey.id, { journey: structuredClone(journey), version: 1 }]),
    );
    const layerKey = (layer: Pick<JourneyLayer, 'level' | 'ownerId' | 'journeyId'>) =>
        `${layer.level}/${layer.ownerId}/${layer.journeyId}`;
    const stored = new Map<string, StoredLayer>(
        layers.map((layer) => [layerKey(layer), { layer: structuredClone(layer), version: 1 }]),
    );
    const check = (current: number, expected: number) => {
        if (current !== expected) throw new JourneyConflictError(current);
    };
    return {
        loadPlatform: async () => [...journeys.values()].map((entry) => structuredClone(entry)),
        savePlatform: async (journey, version) => {
            check(isDraftId(journey.id) ? 0 : journeys.get(journey.id)?.version ?? 0, version);
            const saved = issueDraftIds(structuredClone(journey));
            const entry = { journey: saved, version: version + 1 };
            journeys.set(saved.id, entry);
            return structuredClone(entry);
        },
        deletePlatform: async (journeyId, version) => {
            check(journeys.get(journeyId)?.version ?? 0, version);
            journeys.delete(journeyId);
            [...stored.keys()].filter((key) => key.endsWith(`/${journeyId}`)).forEach((key) => stored.delete(key));
        },
        loadLayers: async (level, ownerId) =>
            [...stored.values()]
                .filter((entry) => entry.layer.level === level && entry.layer.ownerId === ownerId)
                .map((entry) => structuredClone(entry)),
        saveLayer: async (layer, version) => {
            const key = layerKey(layer);
            check(stored.get(key)?.version ?? 0, version);
            if (!journeys.has(layer.journeyId)) throw new JourneyRejectedError('no platform journey');
            if (Object.keys(layer.phases).length === 0) {
                stored.delete(key);
                return undefined;
            }
            const entry = { layer: issueDraftIds(structuredClone(layer)), version: version + 1 };
            stored.set(key, entry);
            return structuredClone(entry);
        },
    };
};
