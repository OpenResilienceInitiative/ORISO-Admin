import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { snackbar } from '../components/Snackbar';
import {
    getSessionPolicyHistory,
    getSessionPolicySettings,
    updateSessionPolicySettings,
} from '../api/tenant/sessionPolicySettings';
import { FETCH_ERRORS } from '../api/fetchData';

export const SESSION_POLICY_SETTINGS_QUERY_KEY = ['session-policy-settings'] as const;
export const SESSION_POLICY_HISTORY_QUERY_KEY = ['session-policy-settings', 'history'] as const;

/** fetchData rejects with an Error whose message is a FETCH_ERRORS code, or with the raw Response. */
const errorKey = (error: Error | Response) => {
    if (!(error instanceof Error)) return 'globalSettings.sessionPolicy.error.generic';
    if (error.message === FETCH_ERRORS.CONFLICT) return 'globalSettings.sessionPolicy.error.conflict';
    if (error.message === FETCH_ERRORS.BAD_REQUEST) return 'globalSettings.sessionPolicy.error.invalid';
    if (error.message === FETCH_ERRORS.FORBIDDEN) return 'globalSettings.sessionPolicy.error.forbidden';
    return 'globalSettings.sessionPolicy.error.generic';
};

export const useSessionPolicySettings = (enabled = true) => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const query = useQuery({
        queryKey: SESSION_POLICY_SETTINGS_QUERY_KEY,
        queryFn: getSessionPolicySettings,
        enabled,
        retry: false,
        refetchOnWindowFocus: false,
    });
    const history = useQuery({
        queryKey: SESSION_POLICY_HISTORY_QUERY_KEY,
        queryFn: getSessionPolicyHistory,
        enabled,
        retry: false,
        refetchOnWindowFocus: false,
    });
    const mutation = useMutation({
        mutationFn: updateSessionPolicySettings,
        onSuccess: async (confirmed) => {
            queryClient.setQueryData(SESSION_POLICY_SETTINGS_QUERY_KEY, confirmed);
            snackbar.success({ content: t('globalSettings.sessionPolicy.saveSuccess'), duration: 3 });
            // The save wrote new log lines.
            await queryClient.invalidateQueries({ queryKey: SESSION_POLICY_HISTORY_QUERY_KEY, exact: true });
        },
        onError: async (error) => {
            snackbar.error({ content: t(errorKey(error)) });
            if (error instanceof Error && error.message === FETCH_ERRORS.CONFLICT) {
                await queryClient.refetchQueries({ queryKey: SESSION_POLICY_SETTINGS_QUERY_KEY, exact: true });
            }
        },
    });
    return {
        ...query,
        history: history.data,
        isHistoryLoading: history.isLoading,
        historyError: history.error,
        save: mutation.mutate,
        isSaving: mutation.isPending,
    };
};
