import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import i18next from 'i18next';
import { useAdminFeedback } from '../../../../../hooks/useAdminFeedback';
import { useDeleteConsultantOrAgencyAdmin } from '../../../../../hooks/useDeleteConsultantOrAdmin';
import { Modal } from '../../../../../components/Modal';
import { Text } from '../../../../../components/text/Text';
import { X_REASON } from '../../../../../api/fetchData';
import { extractApiErrorReason } from '../../../../../utils/extractApiErrorMessage';
import { ForceDeletion } from './ForceDeletion';

interface DelayedDeletionProps {
    typeOfUser: 'consultants' | 'admins';
    deleteUserId: string;
    onClose: () => void;
}

/**
 * The deletion with a waiting period. For admins, and for counsellors only while the UserService
 * does not offer the immediate deletion yet.
 */
export const DelayedDeletion = ({ typeOfUser, deleteUserId, onClose }: DelayedDeletionProps) => {
    const { message, notification } = useAdminFeedback();
    const { t } = useTranslation();
    const [hasSessions, setHasSessions] = useState(false);
    const [lastConsultantOfAgency, setLastConsultantOfAgency] = useState(false);
    const [force, setForce] = useState(false);
    const { mutate: deleteConsultant } = useDeleteConsultantOrAgencyAdmin({
        typeOfUser,
        onSuccess: () => {
            message.success({
                content: t('message.counselor.delete.success'),
                duration: 3,
            });
            onClose();
        },
        onError: async (error: Error | Response) => {
            if (error instanceof Response) {
                const reason = await extractApiErrorReason(error);
                switch (reason) {
                    case X_REASON.CONSULTANT_HAS_ACTIVE_OR_ARCHIVE_SESSIONS:
                        notification.error({
                            message: t('message.counselor.delete.error.hasSessions'),
                        });
                        setHasSessions(true);
                        break;
                    case X_REASON.CONSULTANT_IS_THE_LAST_OF_AGENCY_AND_AGENCY_IS_STILL_ACTIVE:
                        notification.error({
                            message: t('message.counselor.delete.error.lastConsultantOfAgency'),
                        });
                        setLastConsultantOfAgency(true);
                        break;
                    default:
                        message.error({
                            content: i18next.t([`message.error.${reason}`, 'message.error.default']) as string,
                        });
                }
            }
        },
    });

    const deleteLabelKey = hasSessions ? 'forceDelete' : 'delete';

    return (
        <Modal
            titleKey="counselor.modal.headline.delete"
            icon={<DeleteOutlineOutlinedIcon />}
            closable={false}
            cancelLabelKey="btn.cancel.uppercase"
            // The confirm action is hidden entirely for the last consultant of an
            // agency (no valid delete), else labelled force/normal delete.
            okLabelKey={lastConsultantOfAgency ? undefined : deleteLabelKey}
            confirmDisabled={hasSessions && !force}
            onConfirm={() => deleteConsultant({ id: deleteUserId, forceDelete: hasSessions })}
            onClose={onClose}
        >
            <p>{t('counselor.modal.text.delete.text')}</p>

            {hasSessions && !lastConsultantOfAgency && <ForceDeletion checked={force} onChange={setForce} />}

            {lastConsultantOfAgency && (
                <Text text={t('counselor.modal.text.delete.error.lastConsultantOfAgency')} type="error" />
            )}
        </Modal>
    );
};
