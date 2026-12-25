import { useMutation, UseMutationOptions, useQueryClient } from '@tanstack/react-query';
import { fetchData, FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS } from '../api/fetchData';
import { tenantAdminsEndpoint } from '../appConfig';
import { CounselorData } from '../types/counselor';
import { TENANT_QUERY_KEY } from './useSingleTenantData';
import { TENANT_ADMIN_QUERY_KEY, TENANT_ADMINS_QUERY_KEY, useTenantUserAdminData } from './useTenantUserAdminData';
import { parseHalResponse } from '../utils/parseHalResponse';
import { contactEmailForSave } from '../utils/contactEmailForSave';

interface UseAddOrUpdateTenantAdminOptions
    extends UseMutationOptions<CounselorData, Error, CounselorData, Error | Response> {
    id?: string;
    /** The caller says every failure itself: no transport message, the `Response` is handed over. */
    ownsErrorMessages?: boolean;
}

export const useAddOrUpdateTenantAdmin = ({ id, ownsErrorMessages, ...options }: UseAddOrUpdateTenantAdminOptions) => {
    const queryClient = useQueryClient();
    const { data } = useTenantUserAdminData({ id, enabled: !!id && id !== 'add' });

    return useMutation({
        mutationFn: async (formData) => {
            const formValues = formData as CounselorData & { username?: string; password?: string };
            const resolvedUsername = formValues.username?.trim()
                ? formValues.username.trim()
                : data?.username || formValues.email; // MATRIX MIGRATION: backend handles encoding

            const { password, username: ignoredUsername, ...rest } = formValues;
            const body: Record<string, any> = { username: resolvedUsername, ...rest };
            if (password?.trim()) {
                body.password = password.trim();
            }
            // ORISO-Admin#1534: absent keeps the stored contact e-mail, "" clears it.
            body.contactEmail = contactEmailForSave(
                body.contactEmail,
                (data as { contactEmail?: string | null } | undefined)?.contactEmail,
                !!id,
            );
            if (body.contactEmail === undefined) delete body.contactEmail;
            const bodyData = JSON.stringify(body);

            const response = await fetchData({
                url: `${tenantAdminsEndpoint}${id ? `/${id}` : ''}`,
                method: id ? FETCH_METHODS.PUT : FETCH_METHODS.POST,
                responseHandling: [
                    FETCH_SUCCESS.CONTENT,
                    FETCH_ERRORS.BAD_REQUEST_WITH_RESPONSE,
                    FETCH_ERRORS.CONFLICT_WITH_RESPONSE,
                    ownsErrorMessages ? FETCH_ERRORS.CATCH_ALL_SILENT : FETCH_ERRORS.CATCH_ALL,
                ],
                bodyData,
            });

            const normalizedResponse = await parseHalResponse(response);
            if (normalizedResponse && typeof normalizedResponse === 'object' && '_embedded' in normalizedResponse) {
                // eslint-disable-next-line no-underscore-dangle
                const embeddedData = (normalizedResponse as { _embedded: CounselorData })._embedded;
                return embeddedData;
            }

            return {
                ...(formValues as CounselorData),
            } as CounselorData;
        },
        ...options,
        onSuccess: (responseData, variables, onMutateResult, context) => {
            if (responseData?.id) {
                queryClient.setQueryData([TENANT_ADMIN_QUERY_KEY, responseData.id], responseData);
            }
            queryClient.invalidateQueries({ queryKey: [TENANT_ADMINS_QUERY_KEY] });
            queryClient.removeQueries({ queryKey: [TENANT_QUERY_KEY] });
            options?.onSuccess?.(responseData, variables, onMutateResult, context);
        },
    });
};
