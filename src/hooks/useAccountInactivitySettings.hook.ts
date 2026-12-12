import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { snackbar } from '../components/Snackbar';
import { getAccountInactivitySettings, updateAccountInactivitySettings } from '../api/tenant/accountInactivitySettings';
import { FETCH_ERRORS } from '../api/fetchData';
import { settingsSaveErrorKey } from '../utils/settingsSaveErrorKey';

export const ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY = ['account-inactivity-settings'] as const;

const errorKey = (error: Error | Response) => settingsSaveErrorKey('globalSettings.accountInactivity', error);

export const useAccountInactivitySettings = (enabled = true) => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const query = useQuery({
        queryKey: ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY,
        queryFn: getAccountInactivitySettings,
        enabled,
        retry: false,
        refetchOnWindowFocus: false,
    });
    const mutation = useMutation({
        mutationFn: updateAccountInactivitySettings,
        onSuccess: (confirmed) => {
            queryClient.setQueryData(ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY, confirmed);
            snackbar.success({ content: t('globalSettings.accountInactivity.saveSuccess'), duration: 3 });
        },
        onError: async (error) => {
            snackbar.error({ content: t(errorKey(error)) });
            if (error instanceof Error && error.message === FETCH_ERRORS.CONFLICT) {
                await queryClient.refetchQueries({ queryKey: ACCOUNT_INACTIVITY_SETTINGS_QUERY_KEY, exact: true });
            }
        },
    });
    return { ...query, save: mutation.mutate, isSaving: mutation.isPending };
};
