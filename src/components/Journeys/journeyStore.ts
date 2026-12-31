/* eslint-disable max-classes-per-file -- the two errors of the store port belong together */
import {
    DEFAULT_REGISTRATION_ENTRY,
    registrationEntryProblems,
    type Journey,
    type JourneyLevel,
    type RegistrationEntry,
} from './journey';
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

export interface StoredEntry {
    entry: RegistrationEntry;
    version: number;
}

export interface JourneyStore {
    loadPlatform(): Promise<StoredJourney[]>;
    savePlatform(journey: Journey, version: number): Promise<StoredJourney>;
    deletePlatform(journeyId: string, version: number): Promise<void>;
    loadLayers(level: Exclude<JourneyLevel, 'platform'>, ownerId: string): Promise<StoredLayer[]>;
    /** Resolves `undefined` when the layer is empty and was removed. */
    saveLayer(layer: JourneyLayer, version: number): Promise<StoredLayer | undefined>;
    /** Version 0 with the default entry while none is stored. Platform only. */
    loadEntry(): Promise<StoredEntry>;
    saveEntry(entry: RegistrationEntry, version: number): Promise<StoredEntry>;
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
 * Saves what changed between what the server holds and what the editor applies: new and changed
 * journeys, and deletes the removed ones, each with the version the server last answered. Returns
 * the stored state; the first failure stops the run (what was saved before it stays saved, and is
 * remembered in `progress` for the next try).
 *
 * "What the server holds" is what was loaded with the writes of earlier tries on top, so a draft
 * changed between two tries is compared, versioned and deleted against what is really stored.
 *
 * UserService checks every journey against the others as stored at that moment, so the order
 * matters: a journey that takes a topic or a link address waits until the journey holding it has
 * given it up or is deleted. Journeys that would have to give to each other (a swap) cannot be
 * saved one by one; that is refused before anything is written.
 */
export const savePlatformChanges = async (
    store: JourneyStore,
    loaded: StoredJourney[],
    next: Journey[],
    progress: SaveProgress = newSaveProgress(),
): Promise<StoredJourney[]> => {
    // By the id the editor uses: what was sent last, and what the server answered to it.
    const current = new Map<string, { sent: Journey; stored: StoredJourney; created: boolean }>();
    loaded.forEach((entry) => {
        if (!progress.deleted.has(entry.journey.id)) {
            current.set(entry.journey.id, { sent: entry.journey, stored: entry, created: false });
        }
    });
    const loadedIds = new Set(loaded.map((entry) => entry.journey.id));
    progress.journeys.forEach((done, id) => current.set(id, { ...done, created: !loadedIds.has(id) }));

    const holders = new Map<string, Set<string>>();
    current.forEach((entry, id) =>
        claimsOf(entry.sent).forEach((claim) => {
            holders.set(claim, (holders.get(claim) ?? new Set()).add(id));
        }),
    );

    const write = async (journey: Journey) => {
        const now = current.get(journey.id);
        if (now && same(now.sent, journey)) return now.stored;
        // Created by an earlier try and edited since: the server knows it under another id by now.
        if (now?.created && isDraftId(journey.id)) throw new JourneyConflictError(now.stored.version);
        // Without `now` the journey is new, or this save deleted it before: then it is made again.
        const stored = await store.savePlatform(journey, now?.stored.version ?? 0);
        progress.journeys.set(journey.id, { sent: journey, stored });
        progress.deleted.delete(journey.id);
        return stored;
    };
    const remove = async (id: string) => {
        const now = current.get(id);
        if (!now) return;
        await store.deletePlatform(now.stored.journey.id, now.stored.version);
        progress.journeys.delete(id);
        progress.deleted.add(id);
    };

    const kept = new Set(next.map((journey) => journey.id));
    const steps = [
        ...next.map((journey) => ({
            id: journey.id,
            run: () => write(journey),
            // Whoever holds what this journey claims has to let go of it first.
            waitsFor: new Set(
                claimsOf(journey).flatMap((claim) =>
                    [...(holders.get(claim) ?? [])].filter((holder) => holder !== journey.id),
                ),
            ),
        })),
        ...[...current.keys()]
            .filter((id) => !kept.has(id))
            .map((id) => ({ id, run: () => remove(id), waitsFor: new Set<string>() })),
    ];

    const results = new Map<string, StoredJourney>();
    let open = steps;
    while (open.length > 0) {
        const waiting = new Set(open.map((step) => step.id));
        const ready = open.find((step) => ![...step.waitsFor].some((id) => waiting.has(id)));
        if (!ready) throw new JourneyRejectedError('journeys exchange topics or link addresses');
        // eslint-disable-next-line no-await-in-loop -- one request after the other; a failure stops the rest
        const stored = await ready.run();
        if (stored) results.set(ready.id, stored);
        open = open.filter((step) => step !== ready);
    }
    return next.map((journey) => results.get(journey.id) as StoredJourney);
};

/**
 * Saves the layers of one owner: changed ones are written, ones gone empty are removed. As for
 * the platform, the writes of earlier tries count as stored, so a layer written by a try that
 * failed later is removed again when the next try no longer has it.
 */
export const saveLayerChanges = async (
    store: JourneyStore,
    loaded: StoredLayer[],
    next: JourneyLayer[],
    progress: SaveProgress = newSaveProgress(),
): Promise<StoredLayer[]> => {
    const current = new Map<string, { sent: JourneyLayer['phases']; stored: StoredLayer }>();
    loaded.forEach((entry) => current.set(entry.layer.journeyId, { sent: entry.layer.phases, stored: entry }));
    progress.layers.forEach((done, journeyId) => {
        if (done.stored) current.set(journeyId, { sent: done.sent, stored: done.stored });
        else current.delete(journeyId);
    });

    const result: StoredLayer[] = [];
    const touched = new Set<string>();
    // eslint-disable-next-line no-restricted-syntax -- one request after the other, on purpose
    for (const layer of next) {
        touched.add(layer.journeyId);
        const now = current.get(layer.journeyId);
        if (now && same(now.sent, layer.phases)) {
            result.push(now.stored);
        } else {
            // eslint-disable-next-line no-await-in-loop -- a failure must stop the rest
            const saved = await store.saveLayer(layer, now?.stored.version ?? 0);
            progress.layers.set(layer.journeyId, { sent: layer.phases, stored: saved });
            if (saved) result.push(saved);
        }
    }
    // eslint-disable-next-line no-restricted-syntax -- see above
    for (const [journeyId, now] of current) {
        if (!touched.has(journeyId)) {
            // eslint-disable-next-line no-await-in-loop -- see above
            await store.saveLayer({ ...now.stored.layer, phases: {} }, now.stored.version);
            progress.layers.set(journeyId, { sent: {}, stored: undefined });
        }
    }
    return result;
};

/** A store in memory with the same version and id rules as the server; for stories and tests. */
export const memoryJourneyStore = (
    initial: Journey[] = [],
    layers: JourneyLayer[] = [],
    initialEntry?: RegistrationEntry,
): JourneyStore => {
    let storedEntry: StoredEntry = initialEntry
        ? { entry: structuredClone(initialEntry), version: 1 }
        : { entry: DEFAULT_REGISTRATION_ENTRY, version: 0 };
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
        loadEntry: async () => structuredClone(storedEntry),
        saveEntry: async (next, version) => {
            check(storedEntry.version, version);
            const problem = registrationEntryProblems(next)[0];
            if (problem) throw new JourneyRejectedError(`${problem.field}: ${problem.code}`);
            storedEntry = { entry: structuredClone(next), version: version + 1 };
            return structuredClone(storedEntry);
        },
    };
};
