import { useMutation, UseMutationOptions } from '@tanstack/react-query';
import { fetchData, FETCH_ERRORS, FETCH_METHODS } from '../api/fetchData';
import { userPasswordChangeEndpoint } from '../appConfig';

export const useUpdateUserPassword = (
    options?: UseMutationOptions<void, Error, { oldPassword: string; newPassword: string }, Error | Response>,
) => {
    return useMutation({
        mutationFn: ({ oldPassword, newPassword }) => {
            return fetchData({
                url: userPasswordChangeEndpoint,
                method: FETCH_METHODS.PUT,
                // The page tells a wrong current password, an unchanged one and a failure apart.
                responseHandling: [
                    FETCH_ERRORS.BAD_REQUEST_WITH_RESPONSE,
                    FETCH_ERRORS.CONFLICT_WITH_RESPONSE,
                    FETCH_ERRORS.CATCH_ALL_SILENT,
                ],
                bodyData: JSON.stringify({ newPassword, oldPassword }),
            });
        },
        ...options,
    });
};
