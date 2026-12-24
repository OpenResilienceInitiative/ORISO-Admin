import { useConsultantDeletionPreview } from '../../../../../hooks/useConsultantDeletion';
import { DelayedDeletion } from './DelayedDeletion';
import { ImmediateDeletion } from './ImmediateDeletion';

interface DeleteUserModalProps {
    typeOfUser: 'consultants' | 'admins';
    deleteUserId: string;
    /**
     * The user list came from a UserService with the immediate deletion: a refused preview then
     * means that the account is gone or out of reach, never that the former deletion applies.
     */
    immediateDeletion?: boolean;
    onClose: () => void;
}

/** How a UserService without the immediate deletion answers: it does not serve the route. */
const isRouteMissing = (error: Error | Response | null) =>
    error instanceof Response && [403, 404, 405].includes(error.status);

const ConsultantDeletion = ({ deleteUserId, immediateDeletion, onClose }: Omit<DeleteUserModalProps, 'typeOfUser'>) => {
    const { data, error, isFetching, refetch } = useConsultantDeletionPreview(deleteUserId);

    if (!immediateDeletion && isRouteMissing(error)) {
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

export const DeleteUserModal = ({ typeOfUser, deleteUserId, immediateDeletion, onClose }: DeleteUserModalProps) =>
    typeOfUser === 'consultants' ? (
        <ConsultantDeletion deleteUserId={deleteUserId} immediateDeletion={immediateDeletion} onClose={onClose} />
    ) : (
        <DelayedDeletion typeOfUser={typeOfUser} deleteUserId={deleteUserId} onClose={onClose} />
    );
