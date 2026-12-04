import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogButton, Modal } from '../../../../Modal';
import EditorHintSnackbar from '../../../../FormPluginEditor/EditorHintSnackbar';
import type { TenantLegalDraftNoticeProps } from '../TenantLegalDraftNotice';
import { toIntlLocale } from '../../../../../utils/language';
import { formatLegalDateTime } from '../../utils/legalDateTime';

/** Whether the notice would only inform (no decision pending) — the case that becomes a snackbar. */
export const isDraftInfoState = ({
    savedAt,
    localSavedAt,
    collision,
    unavailable,
    conflict,
}: Pick<TenantLegalDraftNoticeProps, 'savedAt' | 'localSavedAt' | 'collision' | 'unavailable' | 'conflict'>) =>
    !unavailable && !conflict && !collision && !!(savedAt || localSavedAt);

/**
 * "Imprint: draft from … – not published yet. The previous version stays live until then." as
 * the editor snackbar, with Discard as its one action. The snackbar channel is shared by all
 * legal tiles, so the text names its document and Discard asks first: otherwise a Privacy draft
 * notice shown while the admin works on the Imprint deletes the wrong draft (#1724).
 */
export const DraftStatusSnackbar = ({
    documentName,
    savedAt,
    localSavedAt,
    onDiscard,
    onClose,
    pending = false,
}: {
    /** Display name of the document the draft belongs to, e.g. "Impressum". */
    documentName: string;
    savedAt?: string;
    localSavedAt?: string;
    onDiscard?: () => void;
    onClose: () => void;
    pending?: boolean;
}) => {
    const { t, i18n } = useTranslation();
    const [confirming, setConfirming] = useState(false);
    const label = formatLegalDateTime(localSavedAt ?? savedAt, toIntlLocale(i18n.language));
    return (
        <div data-testid="legal-draft-snackbar">
            {/* The snackbar store drops a pop-up once one of its actions is clicked; unmounting it while the
                dialog is open and mounting it again on Cancel brings the notice back. */}
            {!confirming && (
                <EditorHintSnackbar
                    layout="long"
                    text={t(localSavedAt ? 'legal.draftSnackbar.local' : 'legal.draftSnackbar.saved', {
                        savedAt: label,
                        document: documentName,
                    })}
                    onClose={onClose}
                    onDismiss={onDiscard ? () => setConfirming(true) : undefined}
                    actionLabel={t('legal.draftSnackbar.discard')}
                    actionDisabled={pending}
                    closeLabel={t('legal.draftSnackbar.close')}
                />
            )}
            {confirming && (
                <Modal
                    title={t('legal.draftSnackbar.confirmTitle', { document: documentName })}
                    width={520}
                    onClose={() => setConfirming(false)}
                    footer={
                        <>
                            <DialogButton onClick={() => setConfirming(false)}>
                                {t('legal.draftSnackbar.confirmCancel')}
                            </DialogButton>
                            <DialogButton
                                primary
                                onClick={() => {
                                    setConfirming(false);
                                    onDiscard?.();
                                }}
                            >
                                {t('legal.draftSnackbar.confirmDiscard')}
                            </DialogButton>
                        </>
                    }
                >
                    <p>{t('legal.draftSnackbar.confirmDescription', { document: documentName })}</p>
                </Modal>
            )}
        </div>
    );
};
