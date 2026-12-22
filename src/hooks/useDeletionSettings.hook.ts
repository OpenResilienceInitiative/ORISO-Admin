import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FETCH_ERRORS } from '../api/fetchData';
import { settingsSaveErrorKey } from '../utils/settingsSaveErrorKey';
import { getAccountInactivitySettings, updateAccountInactivitySettings } from '../api/tenant/accountInactivitySettings';
import {
    getSessionPolicyHistory,
    getSessionPolicySettings,
    updateSessionPolicySettings,
} from '../api/tenant/sessionPolicySettings';
import { getDeletionSettings, updateDeletionSettings } from '../api/user/deletionSettings';
import { getTemporaryAccountSettings, updateTemporaryAccountSettings } from '../api/user/temporaryAccountSettings';
import { snackbar } from '../components/Snackbar';
import type {
    DeletionCardData,
    DeletionSavePlan,
    SessionPolicyWithAdmin,
} from '../components/GlobalSettings/DeletionSettingsCard/deletionSettingsModel';
import { sameDeletionValues } from '../components/GlobalSettings/DeletionSettingsCard/deletionSettingsModel';
import { ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY } from './useAccountInactivitySettings.hook';
import { SESSION_POLICY_HISTORY_QUERY_KEY, SESSION_POLICY_SETTINGS_QUERY_KEY } from './useSessionPolicySettings.hook';
import { TEMPORARY_ACCOUNT_SETTINGS_QUERY_KEY } from './useTemporaryAccountSettings.hook';

/** What a store's request rejects with: an Error with a FETCH_ERRORS code, or the raw Response. */
export type SaveFailure = Error | Response;

/** A failed save; `partial` when an earlier store of the same save was already written. */
export class DeletionSaveError extends Error {
    partial = false;

    constructor(readonly failure: SaveFailure) {
        super(failure instanceof Error ? failure.message : 'deletion-settings-save-failed');
        this.name = 'DeletionSaveError';
    }
}

export const DELETION_SETTINGS_QUERY_KEY = ['deletion-settings'] as const;

export type UnavailableReason = 'forbidden' | 'failed' | undefined;
const unavailableReason = (error: Error | null): UnavailableReason => {
    if (!error) return undefined;
    return error.message === FETCH_ERRORS.FORBIDDEN ? 'forbidden' : 'failed';
};

/**
 * React Query keeps the last values when a reload fails. After a 403 they are no longer for this
 * admin: a preset or save planned from them would be refused after other stores were written.
 */
const permittedData = <T>({ data, error }: { data: T | undefined; error: Error | null }) =>
    unavailableReason(error) === 'forbidden' ? undefined : data;

const QUERY = { retry: false, refetchOnWindowFocus: false } as const;

export const deletionSaveErrorKey = (error: SaveFailure) => settingsSaveErrorKey('globalSettings.deletion', error);

/**
 * The four stores the "Löschen" card shows (ADR-049 D8). Each keeps its own endpoint and query
 * key, so the other cards of the page stay in step. Every admin may read the deletion settings
 * (D4); the older stores may still answer 403 to other roles, and their values are then left out.
 */
export const useDeletionSettings = () => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const deletion = useQuery({ queryKey: DELETION_SETTINGS_QUERY_KEY, queryFn: getDeletionSettings, ...QUERY });
    const accountInactivity = useQuery({
        queryKey: ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY,
        queryFn: getAccountInactivitySettings,
        ...QUERY,
    });
    const temporaryAccounts = useQuery({
        queryKey: TEMPORARY_ACCOUNT_SETTINGS_QUERY_KEY,
        queryFn: getTemporaryAccountSettings,
        ...QUERY,
    });
    const sessionPolicy = useQuery({
        queryKey: SESSION_POLICY_SETTINGS_QUERY_KEY,
        // The Admins row (ADR-049 D5) is shown only once the TenantService sends it.
        queryFn: (): Promise<SessionPolicyWithAdmin> => getSessionPolicySettings(),
        ...QUERY,
    });

    const sessionPolicyHistory = useQuery({
        queryKey: SESSION_POLICY_HISTORY_QUERY_KEY,
        queryFn: getSessionPolicyHistory,
        ...QUERY,
    });

    const refetchAll = () =>
        Promise.all(
            [
                DELETION_SETTINGS_QUERY_KEY,
                ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY,
                TEMPORARY_ACCOUNT_SETTINGS_QUERY_KEY,
                SESSION_POLICY_SETTINGS_QUERY_KEY,
                SESSION_POLICY_HISTORY_QUERY_KEY,
            ].map((queryKey) => queryClient.invalidateQueries({ queryKey, exact: true })),
        );

    /**
     * One request per store, one after the other: the new deletion settings first (they carry the
     * preset for the log), then the older stores. The first failure stops the rest.
     */
    const mutation = useMutation({
        mutationFn: async (plan: DeletionSavePlan) => {
            let saved = 0;
            /** A read still in flight must not replace the saved answer when it lands later. */
            const keep = async (queryKey: readonly string[], answer: DeletionCardData[keyof DeletionCardData]) => {
                await queryClient.cancelQueries({ queryKey, exact: true });
                queryClient.setQueryData(queryKey, answer);
                saved += 1;
            };
            try {
                if (plan.deletion) {
                    // Compare with a fresh read first, so a stale draft stops before any value is sent.
                    // The server also refuses each change whose expectedValue is no longer stored (409).
                    if (plan.deletionBase && !sameDeletionValues(plan.deletionBase, await getDeletionSettings())) {
                        throw new Error(FETCH_ERRORS.CONFLICT);
                    }
                    await keep(DELETION_SETTINGS_QUERY_KEY, await updateDeletionSettings(plan.deletion));
                }
                if (plan.accountInactivity) {
                    await keep(
                        ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY,
                        await updateAccountInactivitySettings(plan.accountInactivity),
                    );
                }
                if (plan.temporaryAccounts) {
                    await keep(
                        TEMPORARY_ACCOUNT_SETTINGS_QUERY_KEY,
                        await updateTemporaryAccountSettings(plan.temporaryAccounts),
                    );
                }
                if (plan.sessionPolicy) {
                    await keep(
                        SESSION_POLICY_SETTINGS_QUERY_KEY,
                        await updateSessionPolicySettings(plan.sessionPolicy),
                    );
                    // The save wrote new log lines.
                    await queryClient.invalidateQueries({ queryKey: SESSION_POLICY_HISTORY_QUERY_KEY, exact: true });
                }
            } catch (error) {
                const failure = error instanceof Error || error instanceof Response ? error : new Error(String(error));
                throw Object.assign(new DeletionSaveError(failure), { partial: saved > 0 });
            }
        },
        onSuccess: () => {
            snackbar.success({ content: t('globalSettings.deletion.saveSuccess'), duration: 3 });
        },
        onError: async (error) => {
            const failure = error instanceof DeletionSaveError ? error : new DeletionSaveError(error);
            const message = t(deletionSaveErrorKey(failure.failure));
            snackbar.error({
                content: failure.partial ? `${t('globalSettings.deletion.error.partial')} ${message}` : message,
            });
            await refetchAll();
        },
    });

    const data: DeletionCardData = {
        deletion: deletion.data,
        accountInactivity: permittedData(accountInactivity),
        temporaryAccounts: permittedData(temporaryAccounts),
        sessionPolicy: permittedData(sessionPolicy),
    };
    const olderStores = [accountInactivity, temporaryAccounts, sessionPolicy];
    return {
        data,
        isLoading: deletion.isLoading || olderStores.some((query) => query.isLoading),
        /** The deletion settings could not be loaded: the card has nothing to show. */
        error: deletion.error ?? undefined,
        /** An older store could not be loaded: its values are left out. */
        unavailable: {
            accountInactivity: unavailableReason(accountInactivity.error),
            temporaryAccounts: unavailableReason(temporaryAccounts.error),
            sessionPolicy: unavailableReason(sessionPolicy.error),
        },
        sessionPolicyHistory: {
            changes: sessionPolicyHistory.data,
            isLoading: sessionPolicyHistory.isLoading,
            error: sessionPolicyHistory.error ?? undefined,
        },
        save: mutation.mutate,
        isSaving: mutation.isPending,
    };
};
