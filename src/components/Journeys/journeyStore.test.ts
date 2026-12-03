import { describe, expect, it } from 'vite-plus/test';
import { standardJourney } from './journey';
import { duplicateJourney, shippedJourneys, type Journey } from './journey';
import {
    JourneyConflictError,
    JourneyRejectedError,
    memoryJourneyStore,
    newSaveProgress,
    saveLayerChanges,
    savePlatformChanges,
    type JourneyStore,
} from './journeyStore';
import { isDraftId, nextId } from './ids';

const mail = (id: string) => standardJourney('AGENCY_COUNSELLING', id, 1);

describe('saving journeys through the store (#1571)', () => {
    it('saves new and changed journeys and deletes removed ones, each at its loaded version', async () => {
        const store = memoryJourneyStore([mail('a'), mail('b')]);
        const loaded = await store.loadPlatform();
        const renamed = { ...mail('a'), name: 'Neu' };
        const saved = await savePlatformChanges(store, loaded, [renamed, mail('c')]);
        expect(saved.map((entry) => [entry.journey.id, entry.version])).toEqual([
            ['a', 2],
            ['c', 1],
        ]);
        expect((await store.loadPlatform()).map((entry) => entry.journey.id).sort()).toEqual(['a', 'c']);
    });

    it('leaves an unchanged journey alone', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const loaded = await store.loadPlatform();
        expect(await savePlatformChanges(store, loaded, [mail('a')])).toEqual(loaded);
    });

    it('refuses to overwrite what another admin saved meanwhile', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const mine = await store.loadPlatform();
        const theirs = await store.loadPlatform();
        await savePlatformChanges(store, theirs, [{ ...mail('a'), name: 'Theirs' }]);
        await expect(savePlatformChanges(store, mine, [{ ...mail('a'), name: 'Mine' }])).rejects.toBeInstanceOf(
            JourneyConflictError,
        );
    });

    it('writes a Träger layer and removes it once it is empty', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const layer = { journeyId: 'a', level: 'tenant' as const, ownerId: 't1', phases: { flight: [] } };
        const saved = await saveLayerChanges(store, [], [layer]);
        expect(saved).toHaveLength(1);
        expect(await saveLayerChanges(store, saved, [])).toEqual([]);
        expect(await store.loadLayers('tenant', 't1')).toEqual([]);
    });
});

describe('ids issued on saving (#1689)', () => {
    it('replaces the draft ids of a new journey and its references, and answers with them', async () => {
        const store = memoryJourneyStore();
        const draft = standardJourney('AGENCY_COUNSELLING', 'new:journey-x', 1);
        const saved = await store.savePlatform(draft, 0);
        expect(saved.journey.id).toMatch(/^journey-/);
        const stepIds = Object.values(saved.journey.phases).flatMap((steps) => steps.map((step) => step.id));
        expect(stepIds.some((id) => id.startsWith('new:'))).toBe(false);
        expect(await savePlatformChanges(store, await store.loadPlatform(), [saved.journey])).toHaveLength(1);
    });

    it('marks what the editor creates as a draft', () => {
        expect(isDraftId(nextId('step'))).toBe(true);
        expect(isDraftId('standard-AGENCY_COUNSELLING:topic')).toBe(false);
    });
});

/** The memory store with the rule of UserService: one topic, one registration journey. */
const withTopicRule = (store: JourneyStore): JourneyStore => ({
    ...store,
    savePlatform: async (journey, version) => {
        const others = (await store.loadPlatform()).filter((entry) => entry.journey.id !== journey.id);
        const taken = new Set(others.flatMap((entry) => entry.journey.routes.registration));
        if (journey.routes.registration.some((topicId) => taken.has(topicId))) {
            throw new JourneyRejectedError('topics registered by another journey');
        }
        return store.savePlatform(journey, version);
    },
});

/** Fails the n-th write (1-based) once, as a dropped connection would. */
const failingOnce = (store: JourneyStore, failAt: number): JourneyStore => {
    let writes = 0;
    const count = () => {
        writes += 1;
        if (writes === failAt) throw new Error('offline');
    };
    return {
        ...store,
        savePlatform: async (journey, version) => {
            count();
            return store.savePlatform(journey, version);
        },
        saveLayer: async (layer, version) => {
            count();
            return store.saveLayer(layer, version);
        },
    };
};

const registering = (id: string, topics: number[]): Journey => ({
    ...mail(id),
    routes: { registration: topics, links: [] },
});

describe('the order of a save (#1565)', () => {
    it('moves a registration topic to a journey that is saved before the one giving it up', async () => {
        const store = withTopicRule(memoryJourneyStore([registering('a', []), registering('b', [7])]));
        const loaded = await store.loadPlatform();
        const saved = await savePlatformChanges(store, loaded, [registering('a', [7]), registering('b', [])]);
        expect(saved.map((entry) => [entry.journey.id, entry.journey.routes.registration])).toEqual([
            ['a', [7]],
            ['b', []],
        ]);
    });

    it('gives the topic of a deleted journey to another one in the same save', async () => {
        const store = withTopicRule(memoryJourneyStore([registering('a', []), registering('b', [7])]));
        const saved = await savePlatformChanges(store, await store.loadPlatform(), [registering('a', [7])]);
        expect(saved).toHaveLength(1);
        expect((await store.loadPlatform()).map((entry) => entry.journey.id)).toEqual(['a']);
    });
});

describe('saving again after a save that stopped halfway (#1565)', () => {
    it('does not conflict with its own first try and creates a new journey once', async () => {
        const memory = memoryJourneyStore([mail('a'), mail('c')]);
        const loaded = await memory.loadPlatform();
        const next = [{ ...mail('a'), name: 'A2' }, mail('new:journey-x'), { ...mail('c'), name: 'C2' }];
        const progress = newSaveProgress();
        await expect(savePlatformChanges(failingOnce(memory, 3), loaded, next, progress)).rejects.toThrow('offline');

        const saved = await savePlatformChanges(memory, loaded, next, progress);
        expect(saved.map((entry) => entry.journey.name)).toEqual(['A2', '', 'C2']);
        expect(await memory.loadPlatform()).toHaveLength(3);
    });

    it('asks to reload when a journey created by the first try was edited before the second', async () => {
        const memory = memoryJourneyStore([mail('a')]);
        const loaded = await memory.loadPlatform();
        const created = mail('new:journey-x');
        const progress = newSaveProgress();
        await expect(
            savePlatformChanges(failingOnce(memory, 2), loaded, [created, { ...mail('a'), name: 'A2' }], progress),
        ).rejects.toThrow('offline');
        await expect(
            savePlatformChanges(
                memory,
                loaded,
                [
                    { ...created, name: 'Edited' },
                    { ...mail('a'), name: 'A2' },
                ],
                progress,
            ),
        ).rejects.toBeInstanceOf(JourneyConflictError);
        expect(await memory.loadPlatform()).toHaveLength(2);
    });

    it('goes on with the layers that were not written yet', async () => {
        const memory = memoryJourneyStore([mail('a'), mail('b')]);
        const layer = (journeyId: string) => ({
            journeyId,
            level: 'tenant' as const,
            ownerId: 't1',
            phases: { flight: [] },
        });
        const progress = newSaveProgress();
        await expect(saveLayerChanges(failingOnce(memory, 2), [], [layer('a'), layer('b')], progress)).rejects.toThrow(
            'offline',
        );
        expect(await saveLayerChanges(memory, [], [layer('a'), layer('b')], progress)).toHaveLength(2);
    });
});

describe('a draft changed between two tries (#1678)', () => {
    const registrations = async (store: JourneyStore) =>
        Object.fromEntries(
            (await store.loadPlatform()).map((entry) => [entry.journey.id, entry.journey.routes.registration]),
        );

    it('orders a chain of moves: each journey waits for the one that holds its topic', async () => {
        const memory = memoryJourneyStore([registering('a', [1]), registering('b', [2]), registering('c', [])]);
        const store = withTopicRule(memory);
        await savePlatformChanges(store, await store.loadPlatform(), [
            registering('c', [2]),
            registering('b', [1]),
            registering('a', []),
        ]);
        expect(await registrations(store)).toEqual({ a: [], b: [1], c: [2] });
    });

    it('refuses a swap before anything is written', async () => {
        const store = withTopicRule(memoryJourneyStore([registering('a', [1]), registering('b', [2])]));
        const loaded = await store.loadPlatform();
        await expect(
            savePlatformChanges(store, loaded, [registering('a', [2]), registering('b', [1])]),
        ).rejects.toBeInstanceOf(JourneyRejectedError);
        expect(await store.loadPlatform()).toEqual(loaded);
    });

    it('releases a topic the first try gave to a journey before another one takes it', async () => {
        const memory = memoryJourneyStore([registering('a', []), registering('b', []), registering('c', [])]);
        const loaded = await memory.loadPlatform();
        const progress = newSaveProgress();
        // First try: a takes topic 7 (stored), then b fails.
        await expect(
            savePlatformChanges(
                failingOnce(memory, 2),
                loaded,
                [registering('a', [7]), { ...registering('b', []), name: 'B2' }, registering('c', [])],
                progress,
            ),
        ).rejects.toThrow('offline');
        // Second try: the topic goes to c, which comes before a in the list.
        await savePlatformChanges(
            withTopicRule(memory),
            loaded,
            [registering('c', [7]), registering('a', []), { ...registering('b', []), name: 'B2' }],
            progress,
        );
        expect(await registrations(memory)).toEqual({ a: [], b: [], c: [7] });
    });

    it('makes a journey again that the first try deleted and the second one keeps', async () => {
        const memory = memoryJourneyStore([registering('a', [7]), registering('b', [])]);
        const loaded = await memory.loadPlatform();
        const progress = newSaveProgress();
        // First try: a is deleted, then giving its topic to b fails.
        await expect(
            savePlatformChanges(failingOnce(memory, 1), loaded, [registering('b', [7])], progress),
        ).rejects.toThrow('offline');
        expect((await memory.loadPlatform()).map((entry) => entry.journey.id)).toEqual(['b']);
        // Second try: the admin took the change back.
        const saved = await savePlatformChanges(
            memory,
            loaded,
            [registering('a', [7]), registering('b', [])],
            progress,
        );
        expect(saved.map((entry) => entry.journey.id)).toEqual(['a', 'b']);
        expect(await registrations(memory)).toEqual({ a: [7], b: [] });
    });

    it('deletes a journey the first try created when the second one no longer has it', async () => {
        const memory = memoryJourneyStore([mail('a')]);
        const loaded = await memory.loadPlatform();
        const progress = newSaveProgress();
        await expect(
            savePlatformChanges(
                failingOnce(memory, 2),
                loaded,
                [mail('new:journey-x'), { ...mail('a'), name: 'A2' }],
                progress,
            ),
        ).rejects.toThrow('offline');
        expect(await memory.loadPlatform()).toHaveLength(2);
        await savePlatformChanges(memory, loaded, [{ ...mail('a'), name: 'A2' }], progress);
        expect((await memory.loadPlatform()).map((entry) => entry.journey.id)).toEqual(['a']);
    });

    it('deletes a journey at the version its own first try stored', async () => {
        const memory = memoryJourneyStore([mail('a'), mail('b')]);
        const loaded = await memory.loadPlatform();
        const progress = newSaveProgress();
        await expect(
            savePlatformChanges(
                failingOnce(memory, 2),
                loaded,
                [
                    { ...mail('a'), name: 'A2' },
                    { ...mail('b'), name: 'B2' },
                ],
                progress,
            ),
        ).rejects.toThrow('offline');
        await savePlatformChanges(memory, loaded, [{ ...mail('b'), name: 'B2' }], progress);
        expect((await memory.loadPlatform()).map((entry) => entry.journey.id)).toEqual(['b']);
    });

    it('removes a layer the first try wrote when the second one no longer has it', async () => {
        const memory = memoryJourneyStore([mail('a'), mail('b')]);
        const layer = (journeyId: string) => ({
            journeyId,
            level: 'tenant' as const,
            ownerId: 't1',
            phases: { flight: [] },
        });
        const progress = newSaveProgress();
        await expect(saveLayerChanges(failingOnce(memory, 2), [], [layer('a'), layer('b')], progress)).rejects.toThrow(
            'offline',
        );
        expect(await saveLayerChanges(memory, [], [layer('b')], progress)).toHaveLength(1);
        expect((await memory.loadLayers('tenant', 't1')).map((entry) => entry.layer.journeyId)).toEqual(['b']);
    });
});

describe('the ids of a copy (#1565)', () => {
    it('stay within the 64 characters UserService takes, also for the shipped Mailberatung journey', () => {
        const [standard] = shippedJourneys([]);
        const copy = duplicateJourney([standard], standard.id, nextId('journey'));
        if (!copy) throw new Error('no copy');
        const ids = Object.values(copy.phases).flatMap((steps) => steps.map((step) => step.id));
        expect(ids.length).toBeGreaterThan(0);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.every((id) => /^[A-Za-z0-9:._@-]{1,64}$/.test(id))).toBe(true);
    });
});
