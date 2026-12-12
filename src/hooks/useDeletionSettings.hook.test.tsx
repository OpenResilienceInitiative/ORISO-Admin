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

import { FETCH_ERRORS } from '../api/fetchData';
import { DELETION_SETTINGS_QUERY_KEY, DeletionSaveError, useDeletionSettings } from './useDeletionSettings.hook';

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
    // The early read refuses a stale draft before writing; the UserService's expectedValue check covers the gap after it.
    describe('reads the deletion settings again right before writing them', () => {
        const render = async () => {
            const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
            const wrapper = ({ children }: { children: ReactNode }) => (
                <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
            );
            mocks.getDeletion.mockResolvedValueOnce(dsgvo.deletion);
            const hook = renderHook(() => useDeletionSettings(), { wrapper });
            await waitFor(() => expect(hook.result.current.data.deletion).toEqual(dsgvo.deletion));
            return hook;
        };
        const change = {
            changes: [{ key: 'deletion.chatType.MAIL.readWindow' as const, value: 'P7D', expectedValue: 'P14D' }],
            preset: null,
        };

        it('refuses to write when another admin changed them since the draft began', async () => {
            const { result } = await render();
            const newer = {
                settings: dsgvo.deletion!.settings.map((setting) =>
                    setting.key === 'deletion.chatType.LIVE_CHAT.retention' ? { ...setting, value: 'P3D' } : setting,
                ),
            };
            mocks.getDeletion.mockResolvedValue(newer);
            const onError = vi.fn();
            act(() => result.current.save({ deletion: change, deletionBase: dsgvo.deletion }, { onError }));
            await waitFor(() => expect(onError).toHaveBeenCalled());
            expect(mocks.updateDeletion).not.toHaveBeenCalled();
            const error: unknown = onError.mock.calls[0][0];
            expect(error).toBeInstanceOf(DeletionSaveError);
            expect(error instanceof DeletionSaveError && error.message).toBe(FETCH_ERRORS.CONFLICT);
        });

        it('writes when the values are still those the draft began with', async () => {
            const { result } = await render();
            mocks.getDeletion.mockResolvedValue(dsgvo.deletion);
            mocks.updateDeletion.mockResolvedValueOnce(dsgvo.deletion);
            const onSuccess = vi.fn();
            act(() => result.current.save({ deletion: change, deletionBase: dsgvo.deletion }, { onSuccess }));
            await waitFor(() => expect(onSuccess).toHaveBeenCalled());
            expect(mocks.updateDeletion).toHaveBeenCalledWith(change);
        });

        it('reports a conflict when another admin saved between the early read and the write', async () => {
            const { result } = await render();
            mocks.getDeletion.mockResolvedValue(dsgvo.deletion);
            mocks.updateDeletion.mockRejectedValueOnce(new Error(FETCH_ERRORS.CONFLICT));
            const onError = vi.fn();
            act(() => result.current.save({ deletion: change, deletionBase: dsgvo.deletion }, { onError }));
            await waitFor(() => expect(onError).toHaveBeenCalled());
            expect(mocks.updateDeletion).toHaveBeenCalledWith(change);
            const error: unknown = onError.mock.calls[0][0];
            expect(error).toBeInstanceOf(DeletionSaveError);
            expect(error instanceof DeletionSaveError && error.message).toBe(FETCH_ERRORS.CONFLICT);
            expect(error instanceof DeletionSaveError && error.partial).toBe(false);
        });
    });
});
