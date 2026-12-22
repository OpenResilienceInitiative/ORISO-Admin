import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import type { DpaConfirmation, DpaConfirmationState } from '../../../api/accountInvites/dpaConfirmations';
import { M3Tooltip } from '../../../components/M3Tooltip';
import type { HeldDpaConfirmation } from '../DpaConfirmationDialog';
import styles from './inviteProgressBoard.module.scss';

const COPY: Record<
    DpaConfirmationState,
    { label: [key: string, fallback: string]; hint: [key: string, fallback: string] }
> = {
    SENT: {
        label: ['links.dpaConfirmation.state.sent', 'Bestätigung gesendet'],
        hint: [
            'links.dpaConfirmation.hint.sent',
            'Die Bestätigung der Vertragsunterlagen ging am {{date}} an {{email}}.',
        ],
    },
    PENDING: {
        label: ['links.dpaConfirmation.state.pending', 'Bestätigung unterwegs'],
        hint: [
            'links.dpaConfirmation.hint.pending',
            'Die Bestätigung der Vertragsunterlagen wird automatisch an {{email}} gesendet.',
        ],
    },
    HELD_ADDRESS_CHANGED: {
        label: ['links.dpaConfirmation.state.addressChanged', 'Bestätigung: Adresse geändert'],
        hint: [
            'links.dpaConfirmation.hint.addressChanged',
            'Nicht gesendet: Die Adresse {{email}} hat sich vor dem Versand geändert. Klicken, um zu handeln.',
        ],
    },
    HELD_DELIVERY_UNCLEAR: {
        label: ['links.dpaConfirmation.state.deliveryUnclear', 'Bestätigung: Versand unklar'],
        hint: [
            'links.dpaConfirmation.hint.deliveryUnclear',
            'Unklar, ob die Bestätigung bei {{email}} ankam. Klicken, um zu handeln.',
        ],
    },
};

const SENT_WITHOUT_DATE: [key: string, fallback: string] = [
    'links.dpaConfirmation.hint.sentWithoutDate',
    'Die Bestätigung der Vertragsunterlagen ging an {{email}}.',
];

export const isHeldConfirmation = (confirmation: DpaConfirmation): confirmation is HeldDpaConfirmation =>
    confirmation.state === 'HELD_ADDRESS_CHANGED' || confirmation.state === 'HELD_DELIVERY_UNCLEAR';

/** State of the contract confirmation mail; a held one is a button that opens its actions. */
export const DpaConfirmationChip = ({
    confirmation,
    displayName,
    formatDate,
    onOpen,
}: {
    confirmation: DpaConfirmation;
    displayName: string;
    /** The board's date format. */
    formatDate: (iso: string) => string;
    onOpen?: (confirmation: HeldDpaConfirmation) => void;
}) => {
    const { t } = useTranslation();
    const { label, hint } = COPY[confirmation.state];
    const { recipientEmail: email, sentAt } = confirmation;
    const date = sentAt && !Number.isNaN(Date.parse(sentAt)) ? formatDate(sentAt) : undefined;
    const text = confirmation.state === 'SENT' && !date ? SENT_WITHOUT_DATE : hint;
    const className = classNames(styles.statusChip, styles.problemChip, {
        [styles.statusChipDead]: isHeldConfirmation(confirmation),
    });

    return (
        <M3Tooltip portal text={t(...text, { email, date })}>
            {isHeldConfirmation(confirmation) && onOpen ? (
                <button
                    type="button"
                    className={classNames(className, styles.confirmationAction)}
                    aria-haspopup="dialog"
                    aria-label={`${t(...label)} – ${displayName}`}
                    onClick={() => onOpen(confirmation)}
                >
                    {t(...label)}
                </button>
            ) : (
                // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- tooltip trigger: the chip explains the state
                <span tabIndex={0} className={className}>
                    {t(...label)}
                </span>
            )}
        </M3Tooltip>
    );
};
