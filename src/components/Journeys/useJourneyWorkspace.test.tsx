import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vite-plus/test';
import { standardJourney, type JourneyStep } from './journey';
import { memoryJourneyStore, type JourneyStore } from './journeyStore';
import { useJourneyWorkspace, type JourneyScope } from './useJourneyWorkspace';

const mail = (id: string) => standardJourney('AGENCY_COUNSELLING', id, 1);
const topics = [{ id: 1, name: 'Schulden' }];
const extra: JourneyStep = {
    id: 'extra',
    kind: 'message',
    title: { de: 'Extra' },
    description: {},
    body: { de: 'Hallo' },
};

const mount = (store: JourneyStore, scope: JourneyScope, topicsComplete = true) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(() => useJourneyWorkspace(store, scope, topics, true, topicsComplete), { wrapper });
};

const ready = async (result: { current: { status: string } }) =>
    waitFor(() => expect(result.current.status).toBe('ready'));

describe('the journeys of one level against the store (#1571)', () => {
    it('shows the shipped journeys while the platform stored none, and saves them as new', async () => {
        const store = memoryJourneyStore();
        const { result } = mount(store, { level: 'platform' });
        await ready(result);
        expect(result.current.journeys.length).toBeGreaterThan(0);
        expect(result.current.suggested).toBe(true);
        let ok = false;
        await act(async () => {
            ok = (await result.current.save(result.current.journeys, result.current.base)).ok;
        });
        expect(ok).toBe(true);
        expect((await store.loadPlatform()).every((entry) => entry.version === 1)).toBe(true);
        await waitFor(() => expect(result.current.suggested).toBe(false));
    });

    it('says "conflict" when someone saved after this admin loaded, and reloads on request', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const { result } = mount(store, { level: 'platform' });
        await ready(result);
        await store.savePlatform({ ...mail('a'), name: 'Theirs' }, 1);
        await act(async () => {
            await result.current.save([{ ...mail('a'), name: 'Mine' }], result.current.base);
        });
        expect(result.current.failure).toBe('conflict');
        act(() => result.current.reload());
        await waitFor(() => expect(result.current.journeys[0].name).toBe('Theirs'));
        expect(result.current.failure).toBeUndefined();
    });

    it('below the platform saves only the own layer and leaves the platform journey alone', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const { result } = mount(store, { level: 'tenant', tenantId: 't1' });
        await ready(result);
        const [journey] = result.current.journeys;
        const edited = { ...journey, phases: { ...journey.phases, flight: [...journey.phases.flight, extra] } };
        await act(async () => {
            await result.current.save([edited], result.current.base);
        });
        expect(result.current.failure).toBeUndefined();
        const [layer] = await store.loadLayers('tenant', 't1');
        expect(Object.keys(layer.layer.phases)).toEqual(['flight']);
        expect((await store.loadPlatform())[0].journey).toEqual(mail('a'));
        await waitFor(() => expect(result.current.journeys[0].phases.flight.map((step) => step.id)).toContain('extra'));
    });

    it('a centre sees its Träger layer under its own', async () => {
        const store = memoryJourneyStore(
            [mail('a')],
            [{ journeyId: 'a', level: 'tenant', ownerId: 't1', phases: { flight: [extra] } }],
        );
        const { result } = mount(store, { level: 'agency', tenantId: 't1', agencyId: 'c1' });
        await ready(result);
        expect(result.current.journeys[0].phases.flight.map((step) => step.id)).toEqual(['extra']);
    });

    it('below the platform says when the platform has nothing stored to layer on', async () => {
        const { result } = mount(memoryJourneyStore(), { level: 'tenant', tenantId: 't1' });
        await ready(result);
        expect(result.current.platformMissing).toBe(true);
    });

    it('reports a load failure instead of showing the shipped journeys', async () => {
        const store = { ...memoryJourneyStore(), loadPlatform: () => Promise.reject(new Error('down')) };
        const { result } = mount(store, { level: 'platform' });
        await waitFor(() => expect(result.current.status).toBe('error'));
    });

    it('a second try after a conflict still conflicts: the draft never overwrites the newer version', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const { result } = mount(store, { level: 'platform' });
        await ready(result);
        const { base } = result.current;
        await store.savePlatform({ ...mail('a'), name: 'Theirs' }, 1);
        await act(async () => {
            await result.current.save([{ ...mail('a'), name: 'Mine' }], base);
        });
        // The refetch has loaded the newer version; the open dialog still saves against its base.
        await waitFor(() => expect(result.current.journeys[0].name).toBe('Theirs'));
        await act(async () => {
            await result.current.save([{ ...mail('a'), name: 'Mine' }], base);
        });
        expect(result.current.failure).toBe('conflict');
        expect((await store.loadPlatform())[0].journey.name).toBe('Theirs');
    });

    it('does not store a deleted topic dropping out of journeys the editor left alone', async () => {
        const withGone = { ...mail('a'), routes: { ...mail('a').routes, registration: [1, 99] } };
        const store = memoryJourneyStore([withGone]);
        const { result } = mount(store, { level: 'platform' });
        await ready(result);
        expect(result.current.prunedTopicsOf('AGENCY_COUNSELLING')).toBe(1);
        await act(async () => {
            await result.current.save(result.current.journeys, result.current.base);
        });
        expect((await store.loadPlatform())[0]).toMatchObject({
            version: 1,
            journey: { routes: { registration: [1, 99] } },
        });
    });

    it('a 403 reads as no access, not as a broken server', async () => {
        const store = { ...memoryJourneyStore(), loadPlatform: () => Promise.reject(new Error('FORBIDDEN')) };
        const { result } = mount(store, { level: 'platform' });
        await waitFor(() => expect(result.current.status).toBe('forbidden'));
    });

    it("keeps the platform's routes when the topic list holds only this admin's topics (#1565)", async () => {
        const withOther = { ...mail('a'), routes: { ...mail('a').routes, registration: [1, 99] } };
        const store = memoryJourneyStore([withOther]);
        const { result } = mount(store, { level: 'platform' }, false);
        await ready(result);
        expect(result.current.prunedTopicsOf('AGENCY_COUNSELLING')).toBe(0);
        expect(result.current.journeys[0].routes.registration).toEqual([1, 99]);
        await act(async () => {
            await result.current.save([{ ...result.current.journeys[0], name: 'Edited' }], result.current.base);
        });
        expect((await store.loadPlatform())[0].journey.routes.registration).toEqual([1, 99]);
    });

    it('calls no topic deleted below the platform when the topic list is not complete (#1565)', async () => {
        const withOther = { ...mail('a'), routes: { ...mail('a').routes, registration: [1, 99] } };
        const { result } = mount(memoryJourneyStore([withOther]), { level: 'tenant', tenantId: 't1' }, false);
        await ready(result);
        expect(result.current.prunedTopicsOf('AGENCY_COUNSELLING')).toBe(0);
        expect(result.current.journeys[0].routes.registration).toEqual([1]);
    });

    it('counts deleted topics per conversation type', async () => {
        const withGone = { ...mail('a'), routes: { ...mail('a').routes, registration: [1, 99] } };
        const { result } = mount(memoryJourneyStore([withGone]), { level: 'platform' });
        await ready(result);
        expect(result.current.prunedTopicsOf('AGENCY_COUNSELLING')).toBe(1);
        expect(result.current.prunedTopicsOf('LIVE_CHAT')).toBe(0);
    });
});

describe('the registration entry with the platform journeys (ADR-040)', () => {
    const multiple = { topicSelection: 'multiple' as const, topicsTitle: { de: 'Welche Probleme?' } };

    it('loads the entry on the platform and saves it with the journeys only when it changed', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const saveEntry = vi.spyOn(store, 'saveEntry');
        const { result } = mount(store, { level: 'platform' });
        await ready(result);
        expect(result.current.base.entry).toEqual({ version: 0, entry: { topicSelection: 'single' } });

        await act(async () => {
            await result.current.save(result.current.journeys, result.current.base, { topicSelection: 'single' });
        });
        expect(saveEntry).not.toHaveBeenCalled();

        let saved: unknown;
        await act(async () => {
            saved = await result.current.save(result.current.journeys, result.current.base, multiple);
        });
        expect(saveEntry).toHaveBeenCalledWith(multiple, 0);
        expect(saved).toMatchObject({ ok: true, entry: multiple });
        await waitFor(() => expect(result.current.base.entry).toEqual({ version: 1, entry: multiple }));
    });

    it('says "conflict" when someone changed the entry after this admin loaded', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const { result } = mount(store, { level: 'platform' });
        await ready(result);
        await store.saveEntry({ topicSelection: 'single', mainTitle: { de: 'Theirs' } }, 0);
        await act(async () => {
            await result.current.save(result.current.journeys, result.current.base, multiple);
        });
        expect(result.current.failure).toBe('conflict');
        expect((await store.loadEntry()).entry.mainTitle).toEqual({ de: 'Theirs' });
    });

    it('is neither loaded nor saved below the platform', async () => {
        const store = memoryJourneyStore([mail('a')]);
        const loadEntry = vi.spyOn(store, 'loadEntry');
        const saveEntry = vi.spyOn(store, 'saveEntry');
        const { result } = mount(store, { level: 'tenant', tenantId: 't1' });
        await ready(result);
        expect(result.current.base.entry).toBeUndefined();
        await act(async () => {
            await result.current.save(result.current.journeys, result.current.base, multiple);
        });
        expect(loadEntry).not.toHaveBeenCalled();
        expect(saveEntry).not.toHaveBeenCalled();
    });

    it('still shows the journeys when the entry cannot be loaded, without offering it', async () => {
        const store = { ...memoryJourneyStore([mail('a')]), loadEntry: () => Promise.reject(new Error('down')) };
        const { result } = mount(store, { level: 'platform' });
        await ready(result);
        expect(result.current.base.entry).toBeUndefined();
    });
});
