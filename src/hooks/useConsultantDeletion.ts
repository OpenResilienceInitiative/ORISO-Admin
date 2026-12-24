import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteConsultantNow, getConsultantDeletionPreview } from '../api/counselor/consultantDeletion';
import { TypeOfUser } from '../enums/TypeOfUser';
import type { ConsultantDeletionPreview, ConsultantDeletionRequest } from '../types/ConsultantDeletion';

/** Read afresh for each dialog: circles and colleagues change, and the answer decides what is deleted. */
export const useConsultantDeletionPreview = (consultantId: string) =>
    useQuery<ConsultantDeletionPreview, Error | Response>({
        queryKey: ['CONSULTANT_DELETION', consultantId],
        queryFn: ({ signal }) => getConsultantDeletionPreview(consultantId, signal),
        staleTime: 0,
        gcTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });

export const useDeleteConsultantNow = (consultantId: string) => {
    const queryClient = useQueryClient();
    return useMutation<Response, Error | Response, ConsultantDeletionRequest>({
        mutationFn: (request) => deleteConsultantNow(consultantId, request),
        // Also after an error: without an answer the account may be gone all the same.
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: [TypeOfUser.Consultants.toUpperCase()] });
            queryClient.invalidateQueries({ queryKey: [TypeOfUser.AgencyAdmins.toUpperCase()] });
        },
    });
};
