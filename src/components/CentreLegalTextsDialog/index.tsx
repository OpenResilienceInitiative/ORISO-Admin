import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useTranslation } from 'react-i18next';
import { Modal } from '../Modal';
import type { AgencyData } from '../../types/agency';

interface CentreLegalTextsDialogProps {
    open: boolean;
    missingLegalTexts?: AgencyData['missingLegalTexts'];
    /** Way to the centre's legal texts; without it the dialog only explains. */
    onOpenLegalTexts?: () => void;
    onClose: () => void;
}

/**
 * ORISO-Admin#1799: a counselling centre without published legal texts cannot be switched active. The service
 * refuses it; this dialog says why and leads to the texts. There is deliberately no way to activate anyway.
 */
export const CentreLegalTextsDialog = ({
    open,
    missingLegalTexts,
    onOpenLegalTexts,
    onClose,
}: CentreLegalTextsDialogProps) => {
    const { t } = useTranslation();
    if (!open) return null;
    const missing = (missingLegalTexts ?? []).map((text) => t(`agency.legalBlock.text.${text}`)).join(', ');

    return (
        <Modal
            titleKey="agency.legalBlock.activation.title"
            icon={<WarningAmberOutlinedIcon />}
            width={600}
            cancelLabelKey="agency.legalBlock.activation.close"
            okLabelKey={onOpenLegalTexts ? 'agency.legalBlock.openLegalTexts' : undefined}
            onConfirm={onOpenLegalTexts}
            onClose={onClose}
        >
            <p>{t('agency.legalBlock.activation.description')}</p>
            {missing && <p>{t('agency.legalBlock.missing', { texts: missing })}</p>}
        </Modal>
    );
};

export default CentreLegalTextsDialog;
