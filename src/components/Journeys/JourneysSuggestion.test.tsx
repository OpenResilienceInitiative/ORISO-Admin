import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { JourneyConflictError, memoryJourneyStore, type JourneyStore } from './journeyStore';
import { shippedJourneys } from './journey';
import { useJourneysInTiles } from './JourneysInTiles';
import type { JourneyScope } from './useJourneyWorkspace';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: { topics?: string }) => (options?.topics ? `${key} ${options.topics}` : key),
        i18n: { language: 'de' },
    }),
}));
let topics = [
    { id: 1, name: 'Schulden' },
    { id: 2, name: 'Sucht' },
];
vi.mock('../../hooks/useTenantTopics', () => ({ useTenantTopics: () => ({ data: topics }) }));
vi.mock('../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({ isSuperAdmin: true, hasRole: () => false }),
}));
vi.mock('../../hooks/useUserPermission', () => ({ useUserPermissions: () => ({ can: () => true }) }));
vi.mock('./GreetingTextsForScope', () => ({ GreetingTextsForScope: () => null }));

const Tile = ({ store, scope }: { store: JourneyStore; scope: JourneyScope }) => {
    const { renderJourneys, dialog } = useJourneysInTiles(scope, { store, enabled: true });
    return (
        <>
            {renderJourneys?.('oneOnOne')}
            {dialog}
        </>
    );
};
const initialTopics = topics;
afterEach(() => {
    topics = initialTopics;
});

const show = (store: JourneyStore, scope: JourneyScope = { level: 'platform' }) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return render(<Tile store={store} scope={scope} />, { wrapper });
};
const adopt = async () => {
    const notice = await screen.findByTestId('journeys-suggestion');
    expect(notice).toHaveTextContent('journeys.suggestion.title');
    fireEvent.click(within(notice).getByRole('button', { name: 'journeys.suggestion.adopt' }));
    return within(await screen.findByTestId('journeys-adopt'));
};

describe('journeys nobody saved yet (#1661)', () => {
    it('are called a suggestion, and adopting them stores all after naming the topics', async () => {
        const store = memoryJourneyStore();
        show(store);
        const confirm = await adopt();
        expect(confirm.getByText('journeys.suggestion.confirm.scope')).toBeInTheDocument();
        expect(confirm.getByText(/Schulden, Sucht/)).toBeInTheDocument();
        expect(await store.loadPlatform()).toHaveLength(0);

        fireEvent.click(confirm.getByRole('button', { name: 'journeys.suggestion.adopt' }));

        await waitFor(() => expect(screen.queryByTestId('journeys-suggestion')).not.toBeInTheDocument());
        const saved = (await store.loadPlatform()).map(({ journey }) => journey);
        expect(saved).toEqual(shippedJourneys(topics));
    });

    it('name the topics that are stored, even when the list changes while the dialog is open', async () => {
        const store = memoryJourneyStore();
        const view = show(store);
        const confirm = await adopt();
        topics = [...initialTopics, { id: 3, name: 'Trauer' }];
        view.rerender(<Tile store={store} scope={{ level: 'platform' }} />);

        expect(confirm.getByText(/Schulden, Sucht/)).toBeInTheDocument();
        expect(confirm.queryByText(/Trauer/)).not.toBeInTheDocument();
    });

    it('stay a suggestion when storing them fails, and the dialog says why', async () => {
        show({
            ...memoryJourneyStore(),
            savePlatform: async () => {
                throw new JourneyConflictError(2);
            },
        });
        const confirm = await adopt();
        fireEvent.click(confirm.getByRole('button', { name: 'journeys.suggestion.adopt' }));
        expect(await confirm.findByTestId('journeys-save-failure')).toBeInTheDocument();
        expect(screen.getByTestId('journeys-suggestion')).toBeInTheDocument();
    });

    it('the editor says what its first save stores', async () => {
        show(memoryJourneyStore());
        fireEvent.click(await screen.findByRole('button', { name: 'journeys.entry.open' }));
        const editor = within(await screen.findByTestId('journeys-dialog'));
        expect(editor.getByText('journeys.suggestion.confirm.scope')).toBeInTheDocument();
    });

    it('below the platform only name who has to act', async () => {
        show(memoryJourneyStore(), { level: 'tenant', tenantId: '2' });
        expect(await screen.findByText('journeys.tile.platformFirst')).toBeInTheDocument();
        expect(screen.queryByTestId('journeys-suggestion')).not.toBeInTheDocument();
    });
});
