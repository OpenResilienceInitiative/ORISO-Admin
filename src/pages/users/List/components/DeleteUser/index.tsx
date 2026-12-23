import { useConsultantDeletionPreview } from '../../../../../hooks/useConsultantDeletion';
import { DelayedDeletion } from './DelayedDeletion';
import { ImmediateDeletion } from './ImmediateDeletion';

interface DeleteUserModalProps {
    typeOfUser: 'consultants' | 'admins';
    deleteUserId: string;
    onClose: () => void;
}

/** How a UserService without the immediate deletion answers: it does not serve the route. */
const isRouteMissing = (error: Error | Response | null) =>
    error instanceof Response && [403, 404, 405].includes(error.status);

const ConsultantDeletion = ({ deleteUserId, onClose }: Omit<DeleteUserModalProps, 'typeOfUser'>) => {
    const { data, error, isFetching, refetch } = useConsultantDeletionPreview(deleteUserId);

    if (isRouteMissing(error)) {
        return <DelayedDeletion typeOfUser="consultants" deleteUserId={deleteUserId} onClose={onClose} />;
    }
    return (
        <ImmediateDeletion
            consultantId={deleteUserId}
            preview={error ? undefined : data}
            isLoading={isFetching}
            onReload={refetch}
            onClose={onClose}
        />
    );
};

export const DeleteUserModal = ({ typeOfUser, deleteUserId, onClose }: DeleteUserModalProps) =>
    typeOfUser === 'consultants' ? (
        <ConsultantDeletion deleteUserId={deleteUserId} onClose={onClose} />
    ) : (
        <DelayedDeletion typeOfUser={typeOfUser} deleteUserId={deleteUserId} onClose={onClose} />
    );
