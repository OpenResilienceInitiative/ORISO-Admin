import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { deletionFixture } from '../components/GlobalSettings/DeletionSettingsCard/fixtures';

const mocks = vi.hoisted(() => ({ getDeletion: vi.fn(), updateDeletion: vi.fn() }));

vi.mock('../api/user/deletionSettings', () => ({
    getDeletionSettings: mocks.getDeletion,
    updateDeletionSettings: mocks.updateDeletion,
}));
// Only the deletion store is under test; the older stores answer at once.
vi.mock('../api/tenant/accountInactivitySettings', () => ({
    getAccountInactivitySettings: async () => ({}),
    updateAccountInactivitySettings: vi.fn(),
}));
vi.mock('../api/user/temporaryAccountSettings', () => ({
    getTemporaryAccountSettings: async () => ({}),
    updateTemporaryAccountSettings: vi.fn(),
}));
vi.mock('../api/tenant/sessionPolicySettings', () => ({
    getSessionPolicySettings: async () => ({}),
    updateSessionPolicySettings: vi.fn(),
}));

import { DELETION_SETTINGS_QUERY_KEY, useDeletionSettings } from './useDeletionSettings.hook';

const dsgvo = deletionFixture('DSGVO_DEFAULTS');
const kdg = deletionFixture('KDG_DEFAULTS');

describe('useDeletionSettings saving', () => {
    beforeEach(() => {
        mocks.getDeletion.mockReset();
        mocks.updateDeletion.mockReset();
    });

    it('keeps the saved answer when an older read lands after it', async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        );
        mocks.getDeletion.mockResolvedValueOnce(dsgvo.deletion);
        const { result } = renderHook(() => useDeletionSettings(), { wrapper });
        await waitFor(() => expect(result.current.data.deletion).toEqual(dsgvo.deletion));

        let answerLateRead: (value: unknown) => void = () => undefined;
        mocks.getDeletion.mockReturnValueOnce(
            new Promise((resolve) => {
                answerLateRead = resolve;
            }),
        );
        queryClient.refetchQueries({ queryKey: DELETION_SETTINGS_QUERY_KEY, exact: true });
        await waitFor(() => expect(mocks.getDeletion).toHaveBeenCalledTimes(2));

        mocks.updateDeletion.mockResolvedValueOnce(kdg.deletion);
        act(() => result.current.save({ deletion: { changes: [], preset: 'KDG_DEFAULTS' } }));
        await waitFor(() => expect(result.current.isSaving).toBe(false));

        await act(async () => {
            answerLateRead(dsgvo.deletion);
            await Promise.resolve();
        });
        expect(queryClient.getQueryData(DELETION_SETTINGS_QUERY_KEY)).toEqual(kdg.deletion);
        expect(result.current.data.deletion).toEqual(kdg.deletion);
    });
});
