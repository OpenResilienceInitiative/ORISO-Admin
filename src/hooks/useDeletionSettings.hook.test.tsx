import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { deletionFixture } from '../components/GlobalSettings/DeletionSettingsCard/fixtures';

const mocks = vi.hoisted(() => ({
    getDeletion: vi.fn(),
    updateDeletion: vi.fn(),
    getInactivity: vi.fn(),
    updateInactivity: vi.fn(),
    updateTemporary: vi.fn(),
    updateSessionPolicy: vi.fn(),
}));

vi.mock('../api/user/deletionSettings', () => ({
    getDeletionSettings: mocks.getDeletion,
    updateDeletionSettings: mocks.updateDeletion,
}));
// The older stores answer at once unless a test says otherwise.
vi.mock('../api/tenant/accountInactivitySettings', () => ({
    getAccountInactivitySettings: mocks.getInactivity,
    updateAccountInactivitySettings: mocks.updateInactivity,
}));
vi.mock('../api/user/temporaryAccountSettings', () => ({
    getTemporaryAccountSettings: async () => ({}),
    updateTemporaryAccountSettings: mocks.updateTemporary,
}));
vi.mock('../api/tenant/sessionPolicySettings', () => ({
    getSessionPolicySettings: async () => ({}),
    getSessionPolicyHistory: async () => [],
    updateSessionPolicySettings: mocks.updateSessionPolicy,
}));

import { FETCH_ERRORS } from '../api/fetchData';
import { ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY } from './useAccountInactivitySettings.hook';
import { DELETION_SETTINGS_QUERY_KEY, DeletionSaveError, useDeletionSettings } from './useDeletionSettings.hook';
import { SESSION_POLICY_SETTINGS_QUERY_KEY } from './useSessionPolicySettings.hook';
import { TEMPORARY_ACCOUNT_SETTINGS_QUERY_KEY } from './useTemporaryAccountSettings.hook';

const dsgvo = deletionFixture('DSGVO_DEFAULTS');
const kdg = deletionFixture('KDG_DEFAULTS');

describe('useDeletionSettings saving', () => {
    beforeEach(() => {
        Object.values(mocks).forEach((mock) => mock.mockReset());
        mocks.getInactivity.mockResolvedValue({});
    });

    it('writes store after store and keeps each confirmed answer under its own key', async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        );
        mocks.getDeletion.mockResolvedValue(dsgvo.deletion);
        const { result } = renderHook(() => useDeletionSettings(), { wrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        // The answers differ from what is sent, so the cache is seen to hold the answer.
        const inactivityAnswer = { ...kdg.accountInactivity!, revision: 91 };
        const temporaryAnswer = { ...kdg.temporaryAccounts!, revision: 92 };
        const policyAnswer = { ...kdg.sessionPolicy!, revision: 93 };
        mocks.updateDeletion.mockResolvedValueOnce(kdg.deletion);
        mocks.updateInactivity.mockResolvedValueOnce(inactivityAnswer);
        mocks.updateTemporary.mockResolvedValueOnce(temporaryAnswer);
        mocks.updateSessionPolicy.mockResolvedValueOnce(policyAnswer);
        const onSuccess = vi.fn();
        act(() =>
            result.current.save(
                {
                    deletion: { changes: [], preset: 'KDG_DEFAULTS' },
                    accountInactivity: kdg.accountInactivity,
                    temporaryAccounts: kdg.temporaryAccounts,
                    sessionPolicy: kdg.sessionPolicy,
                },
                { onSuccess },
            ),
        );
        await waitFor(() => expect(onSuccess).toHaveBeenCalled());

        const order = [mocks.updateDeletion, mocks.updateInactivity, mocks.updateTemporary, mocks.updateSessionPolicy];
        const calls = order.map((mock) => mock.mock.invocationCallOrder[0]);
        expect(calls).toEqual([...calls].sort((a, b) => a - b));
        expect(queryClient.getQueryData(DELETION_SETTINGS_QUERY_KEY)).toEqual(kdg.deletion);
        expect(queryClient.getQueryData(ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY)).toEqual(inactivityAnswer);
        expect(queryClient.getQueryData(TEMPORARY_ACCOUNT_SETTINGS_QUERY_KEY)).toEqual(temporaryAnswer);
        expect(queryClient.getQueryData(SESSION_POLICY_SETTINGS_QUERY_KEY)).toEqual(policyAnswer);
    });

    it('waits for each answer and stops at the store that fails', async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        );
        mocks.getDeletion.mockResolvedValue(dsgvo.deletion);
        const { result } = renderHook(() => useDeletionSettings(), { wrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));

        let answerDeletion: (value: unknown) => void = () => undefined;
        mocks.updateDeletion.mockReturnValueOnce(
            new Promise((resolve) => {
                answerDeletion = resolve;
            }),
        );
        mocks.updateInactivity.mockRejectedValueOnce(new Error(FETCH_ERRORS.CONFLICT));
        const onError = vi.fn();
        act(() =>
            result.current.save(
                {
                    deletion: { changes: [], preset: 'KDG_DEFAULTS' },
                    accountInactivity: kdg.accountInactivity,
                    temporaryAccounts: kdg.temporaryAccounts,
                    sessionPolicy: kdg.sessionPolicy,
                },
                { onError },
            ),
        );
        await waitFor(() => expect(mocks.updateDeletion).toHaveBeenCalled());
        expect(mocks.updateInactivity).not.toHaveBeenCalled();

        // The reload after the failure reads the saved values.
        mocks.getDeletion.mockResolvedValue(kdg.deletion);
        await act(async () => answerDeletion(kdg.deletion));
        await waitFor(() => expect(onError).toHaveBeenCalled());
        const error: unknown = onError.mock.calls[0][0];
        expect(error instanceof DeletionSaveError && error.partial).toBe(true);
        expect(queryClient.getQueryData(DELETION_SETTINGS_QUERY_KEY)).toEqual(kdg.deletion);
        expect(mocks.updateTemporary).not.toHaveBeenCalled();
        expect(mocks.updateSessionPolicy).not.toHaveBeenCalled();
    });

    it('leaves out a store that a reload refuses (403), but keeps the values when a reload only failed', async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        );
        mocks.getDeletion.mockResolvedValue(dsgvo.deletion);
        mocks.getInactivity.mockResolvedValueOnce(dsgvo.accountInactivity);
        const { result } = renderHook(() => useDeletionSettings(), { wrapper });
        await waitFor(() => expect(result.current.data.accountInactivity).toEqual(dsgvo.accountInactivity));
        const reload = () =>
            act(() => queryClient.refetchQueries({ queryKey: ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY, exact: true }));

        mocks.getInactivity.mockRejectedValueOnce(new Error('FAILED'));
        await reload();
        await waitFor(() => expect(result.current.unavailable.accountInactivity).toBe('failed'));
        expect(result.current.data.accountInactivity).toEqual(dsgvo.accountInactivity);

        // React Query still caches the old values: a preset planned from them would end in a 403 halfway.
        mocks.getInactivity.mockRejectedValueOnce(new Error(FETCH_ERRORS.FORBIDDEN));
        await reload();
        await waitFor(() => expect(result.current.unavailable.accountInactivity).toBe('forbidden'));
        expect(result.current.data.accountInactivity).toBeUndefined();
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
                    setting.key === 'deletion.chatType.LIVE_CHAT.retention' ? { ...setting, value: 'P1D' } : setting,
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
