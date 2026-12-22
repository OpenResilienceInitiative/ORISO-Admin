import { useTranslation } from 'react-i18next';
import { HintText } from '../HintText';
import type { AgencyData } from '../../types/agency';

export const LEGAL_TEXTS_MISSING_RESTRICTION = 'legal_texts_missing';

type CentreLegalState = Pick<AgencyData, 'restrictions' | 'missingLegalTexts' | 'legallyBlockedTopicIds'>;

interface CentreLegalBlockNoticeProps {
    centre?: CentreLegalState | null;
    /** Way to the texts; left out where the reader is already there. */
    onOpenLegalTexts?: () => void;
}

/**
 * ORISO-Frontend#3068: a counselling centre is hidden from advice seekers until it has published its own
 * privacy policy, imprint and consent text. Says so, and which texts are missing. Renders nothing for a
 * released centre or a server that does not report the block.
 */
export const CentreLegalBlockNotice = ({ centre, onOpenLegalTexts }: CentreLegalBlockNoticeProps) => {
    const { t } = useTranslation();
    const blocked = centre?.restrictions?.includes(LEGAL_TEXTS_MISSING_RESTRICTION) === true;
    if (!blocked && !centre?.legallyBlockedTopicIds?.length) return null;
    const missing = (centre?.missingLegalTexts ?? []).map((text) => t(`agency.legalBlock.text.${text}`)).join(', ');

    return (
        <HintText
            role="status"
            tone="error"
            data-testid="centre-legal-block-notice"
            title={t(blocked ? 'agency.legalBlock.title' : 'agency.legalBlock.partlyTitle')}
            actions={
                onOpenLegalTexts
                    ? [{ label: t('agency.legalBlock.openLegalTexts'), onClick: onOpenLegalTexts }]
                    : undefined
            }
        >
            {t(blocked ? 'agency.legalBlock.description' : 'agency.legalBlock.partlyDescription')}
            {missing && ` ${t('agency.legalBlock.missing', { texts: missing })}`}
        </HintText>
    );
};

export default CentreLegalBlockNotice;
