import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ForwardToInboxOutlinedIcon from '@mui/icons-material/ForwardToInboxOutlined';
import {
    sendDpaConfirmation,
    type DpaConfirmation,
    type DpaConfirmationState,
} from '../../api/accountInvites/dpaConfirmations';
import { FloatingLabelInput } from '../../components/FloatingLabelInput';
import { Modal } from '../../components/Modal';
import { isValidEmail } from './inviteRules';
import styles from './dpaConfirmationDialog.module.scss';

type HeldState = Extract<DpaConfirmationState, `HELD_${string}`>;
export type HeldDpaConfirmation = DpaConfirmation & { state: HeldState };

const EXPLANATIONS: Record<HeldState, [key: string, fallback: string]> = {
    HELD_ADDRESS_CHANGED: [
        'links.dpaConfirmation.dialog.addressChanged',
        'Die Adresse der Träger-Admin hat sich vor dem Versand geändert. Deshalb wurde nichts gesendet. Bitte prüfen Sie die Adresse.',
    ],
    HELD_DELIVERY_UNCLEAR: [
        'links.dpaConfirmation.dialog.deliveryUnclear',
        'Der Mailserver hat den Versand nicht eindeutig bestätigt. Vielleicht ist die E-Mail schon angekommen. Wenn Sie erneut senden, kommt sie dann doppelt an.',
    ],
};

const failureText = (error: unknown): [key: string, fallback: string] => {
    const status = error instanceof Response ? error.status : undefined;
    if (status === 400) {
        return ['links.dpaConfirmation.error.address', 'Diese E-Mail-Adresse ist ungültig.'];
    }
    if (status === 409) {
        return [
            'links.dpaConfirmation.error.conflict',
            'Die Bestätigung kann gerade nicht gesendet werden: Sie ist inzwischen erledigt oder konnte nicht geprüft werden. Der Stand wurde neu geladen.',
        ];
    }
    return [
        'links.dpaConfirmation.error.send',
        'Der Versand wurde nicht bestätigt. Die Bestätigung bleibt zurückgehalten. Bitte später erneut versuchen.',
    ];
};

export interface DpaConfirmationDialogProps {
    confirmation: HeldDpaConfirmation;
    /** Injectable for stories and tests. */
    send?: typeof sendDpaConfirmation;
    onSent: (confirmation: DpaConfirmation) => void;
    /** The stored state may have changed although nothing was sent. */
    onFailed?: () => void;
    onClose: () => void;
}

/**
 * Releases a held contract confirmation (ORISO-Admin#1624): send it again, send it to another
 * address, or only write to the Träger from the own mail program.
 */
export const DpaConfirmationDialog = ({
    confirmation,
    send = sendDpaConfirmation,
    onSent,
    onFailed,
    onClose,
}: DpaConfirmationDialogProps) => {
    const { t } = useTranslation();
    const [email, setEmail] = useState(confirmation.recipientEmail);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const explanationId = useId();
    const address = email.trim();
    const valid = isValidEmail(address);
    const readdressed = address !== confirmation.recipientEmail;

    const submit = async () => {
        if (!valid || sending) return;
        setSending(true);
        setError(null);
        try {
            onSent(await send(confirmation.id, readdressed ? address : undefined));
        } catch (failure) {
            setError(t(...failureText(failure)));
            setSending(false);
            onFailed?.();
        }
    };

    const subject = t('links.dpaConfirmation.mail.subject', 'Ihre Vertragsunterlagen sind bestätigt');
    const body = t(
        'links.dpaConfirmation.mail.body',
        'Guten Tag,\n\ndie Vertragsunterlagen Ihres Trägers wurden bestätigt. Unsere automatische E-Mail dazu konnte nicht sicher zugestellt werden. Bitte prüfen Sie die E-Mail-Adresse in Ihrem Konto.\n\nFreundliche Grüße',
    );
    const mailto = `mailto:${valid ? encodeURIComponent(address).replace('%40', '@') : ''}?subject=${encodeURIComponent(
        subject,
    )}&body=${encodeURIComponent(body.replaceAll('\n', '\r\n'))}`;

    return (
        <Modal
            titleKey="links.dpaConfirmation.dialog.title"
            icon={<ForwardToInboxOutlinedIcon />}
            okLabelKey={
                readdressed ? 'links.dpaConfirmation.dialog.sendToNew' : 'links.dpaConfirmation.dialog.sendAgain'
            }
            cancelLabelKey="links.dpaConfirmation.dialog.cancel"
            confirmDisabled={!valid}
            confirmLoading={sending}
            confirmDescribedBy={explanationId}
            onConfirm={submit}
            onClose={onClose}
        >
            <div className={styles.body}>
                <p className={styles.text} id={explanationId}>
                    {t(...EXPLANATIONS[confirmation.state])}
                </p>
                <FloatingLabelInput
                    label={t('links.dpaConfirmation.dialog.email', 'E-Mail-Adresse')}
                    type="email"
                    autoComplete="off"
                    maxLength={255}
                    value={email}
                    disabled={sending}
                    error={!valid}
                    supportingText={
                        valid
                            ? undefined
                            : t(
                                  'links.dpaConfirmation.dialog.emailInvalid',
                                  'Bitte eine gültige E-Mail-Adresse eingeben.',
                              )
                    }
                    onChange={(event) => setEmail(event.target.value)}
                />
                <p className={styles.text}>
                    {t(
                        'links.dpaConfirmation.dialog.informHint',
                        'Sie müssen nichts senden: Sie können auch nur den Träger informieren.',
                    )}{' '}
                    <a className={styles.link} href={mailto}>
                        {t('links.dpaConfirmation.dialog.inform', 'Träger per E-Mail informieren')}
                    </a>
                </p>
                <p className={styles.error} role="alert">
                    {error}
                </p>
            </div>
        </Modal>
    );
};

export default DpaConfirmationDialog;
