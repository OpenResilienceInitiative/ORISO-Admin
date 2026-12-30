import { useId, useState } from 'react';
import { Form } from 'antd';
import ForwardToInboxRounded from '@mui/icons-material/ForwardToInboxRounded';
import LinkRounded from '@mui/icons-material/LinkRounded';
import { useTranslation } from 'react-i18next';
import { Modal } from '../Modal';
import { M3Button } from '../M3Button';
import { FieldGrid } from '../FieldGrid';
import { MuiFormField } from '../mui/MuiFormField';
import {
    DpaForwardError,
    DpaForwardFailureKind,
    DpaForwardLink,
    DpaForwardOutcome,
} from '../../api/tenantOnboarding/dpaForward';
import { CopyLinkRow } from './CopyLinkRow';
import { DpaCanonicalMailPreview } from './DpaCanonicalMailPreview';
import styles from './styles.module.scss';
import { Notify } from '../Notify';
import { HintText } from '../HintText';

export interface DpaForwardResult {
    link: DpaForwardLink;
    /** Recipient of the sent mail; null when the link was only copied/shared. */
    recipientEmail: string | null;
    /** The link exists but its mail could not be sent (502). */
    mailFailed: boolean;
}

/**
 * Which canonical preview endpoint the host may use: public onboarding uses its
 * opaque invite token; authenticated admin screens use their tenant ID.
 */
export type DpaForwardSurface = 'public' | 'admin';

export interface DpaForwardDialogProps {
    /**
     * Performs the forward. Without `recipientEmail` it mints a link for manual
     * sharing; with one it also sends the `DPA_FORWARD` mail. Called only when
     * the admin actually asks for a link or sends the mail — never on open.
     * Every issued link stays valid until a signature lands, and only five may
     * be outstanding per onboarding, so a call is a resource, not a warm-up.
     */
    forward: (request: { recipientEmail?: string; recipientName?: string }) => Promise<DpaForwardOutcome>;
    onClose: () => void;
    /** Confirms the delegation — the host flips into its forwarded state. */
    onForwarded: (result: DpaForwardResult) => void;
    /**
     * Declares whether the host is an authenticated admin surface.
     *
     * Both surfaces receive the exact no-send document from UserService. Public
     * requests use the anonymous token-scoped endpoint; admin requests use the
     * authenticated tenant-scoped endpoint.
     */
    surface?: DpaForwardSurface;
    /** Opaque public-onboarding credential used only for the read-only preview. */
    inviteToken?: string;
    /** Tenant selected by an authenticated admin for the read-only preview. */
    tenantId?: number;
    /** Keep the forwarding dialog and its close guard above the host overlay. */
    zIndex?: number;
    titleKey?: string;
    descriptionKey?: string;
}

interface RecipientFormValues {
    recipientName?: string;
    recipientEmail: string;
}

type LinkState =
    /** Nothing minted yet — opening the dialog costs no link (#712). */
    { kind: 'idle' } | { kind: 'loading' } | { kind: 'ready'; link: DpaForwardLink } | { kind: 'error'; why: string };

/** i18n key for a typed backend failure. */
const FAILURE_MESSAGE: Record<DpaForwardFailureKind, string> = {
    UNKNOWN_TOKEN: 'dpaForward.dialog.errorUnknownToken',
    NO_DPA_PUBLISHED: 'dpaForward.dialog.errorNoDpaPublished',
    TOO_MANY_LINKS: 'dpaForward.dialog.errorTooManyLinks',
    FORWARD_BUDGET_EXHAUSTED: 'dpaForward.dialog.errorBudgetExhausted',
    TECHNICAL: 'dpaForward.dialog.linkError',
};

const failureKey = (error: unknown): string =>
    error instanceof DpaForwardError ? FAILURE_MESSAGE[error.kind] : FAILURE_MESSAGE.TECHNICAL;

/**
 * Shared forward-to-authorised-signer dialog (#723, epic #722) — house M3
 * dialog anatomy. One dialog for every surface that delegates the DPA
 * signature: the public onboarding wizard, the Legal Settings card and the
 * pending-signature dialog (#724).
 *
 * The sign link is the primary artefact: copyable for any channel, with the
 * note that it stays valid until the contract is signed no matter where it is
 * shared. The e-mail send is optional and shows the actual DPA_FORWARD mail
 * before anything goes out, through the backend's own renderer on both surfaces
 * (see {@link DpaForwardDialogProps.surface}).
 *
 * **Links are minted on demand, never on open (#712).** Only five links may be
 * outstanding per onboarding (14-day TTL) and every issued one stays valid until
 * a signature lands, so minting on mount let five dialog-opens exhaust a tenant's
 * quota without a single mail being sent. A link is therefore created by exactly
 * the two acts that need one: asking for the copyable link, and sending the mail.
 *
 * The 502 case is deliberately NOT a failure: the backend created the link but
 * could not hand the mail to the SMTP server, so the dialog keeps the copyable
 * link and adds a "mail not sent" notice.
 */
export const DpaForwardDialog = ({
    forward,
    onClose,
    onForwarded,
    surface = 'public',
    inviteToken,
    tenantId,
    zIndex,
    titleKey = 'dpaForward.dialog.title',
    descriptionKey = 'dpaForward.dialog.description',
}: DpaForwardDialogProps) => {
    const { t } = useTranslation();
    const [form] = Form.useForm<RecipientFormValues>();
    const [linkState, setLinkState] = useState<LinkState>({ kind: 'idle' });
    const [sendState, setSendState] = useState<'idle' | 'pending' | 'sent' | 'mail-failed' | 'failed'>('idle');
    const [sendErrorKey, setSendErrorKey] = useState<string>(FAILURE_MESSAGE.TECHNICAL);
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [mailFailed, setMailFailed] = useState(false);
    const [closeGuardOpen, setCloseGuardOpen] = useState(false);
    // The authenticated UserService endpoint has no recipient-name field. Only
    // the public onboarding endpoint may promise a personalised salutation.
    const supportsRecipientName = surface === 'public';

    const link = linkState.kind === 'ready' ? linkState.link : null;
    const confirmHintId = useId();

    /**
     * The host flips into its forwarded state only through this confirm — a
     * dialog that is merely closed leaves the wizard exactly where it was,
     * with a live link (and possibly a sent mail) the flow knows nothing
     * about. The owner did exactly that: sent the mail, overlooked the
     * confirm, closed, and sent again — three times, spending the whole
     * per-invite forward budget on one recipient. So every close gesture
     * (X, Escape, mask, Cancel) is guarded once something was minted: the
     * guard offers to complete the forward, and closing anyway is the
     * explicit second choice, not the default.
     */
    const completeForward = () => {
        if (!link) return;
        onForwarded({ link, recipientEmail: sentTo, mailFailed });
    };

    const requestClose = () => {
        if (link) {
            setCloseGuardOpen(true);
            return;
        }
        onClose();
    };

    /**
     * The explicit "I want a link to share myself" act, and the retry for a
     * failed one. Link-only: no recipient, so no mail goes out. Guarded against
     * a double activation because a second call is a second link out of five.
     */
    const requestLink = async () => {
        if (linkState.kind === 'loading') return;
        setLinkState({ kind: 'loading' });
        try {
            const outcome = await forward({});
            setLinkState({ kind: 'ready', link: outcome.link });
        } catch (error) {
            setLinkState({ kind: 'error', why: failureKey(error) });
        }
    };

    const submitEmail = async (values: RecipientFormValues) => {
        if (sendState === 'pending') return;
        setSendState('pending');
        const recipientEmail = values.recipientEmail.trim();
        // The name drives the salutation the preview shows, so it must travel
        // with the send — otherwise the preview promises a greeting the
        // backend cannot deliver (#842). Empty stays absent: the backend's
        // neutral salutation is the truth for that case.
        const trimmedName = values.recipientName?.trim();
        try {
            const outcome = await forward({
                recipientEmail,
                ...(trimmedName ? { recipientName: trimmedName } : {}),
            });
            // The send issues a fresh link — show THAT one, so the link the
            // admin copies is the newest of the still-valid set.
            setLinkState({ kind: 'ready', link: outcome.link });
            setSentTo(outcome.mailFailed ? null : recipientEmail);
            setMailFailed(outcome.mailFailed);
            setSendState(outcome.mailFailed ? 'mail-failed' : 'sent');
        } catch (error) {
            setSendErrorKey(failureKey(error));
            setSendState('failed');
        }
    };

    return (
        <>
            <Modal
                titleKey={titleKey}
                descriptionKey={descriptionKey}
                icon={<ForwardToInboxRounded fontSize="inherit" />}
                okLabelKey="dpaForward.dialog.confirm"
                cancelLabelKey="cancel"
                confirmDisabled={!link}
                confirmDescribedBy={link ? undefined : confirmHintId}
                onConfirm={completeForward}
                onClose={requestClose}
                className={styles.dialog}
                width={880}
                zIndex={zIndex}
                wrapperTestId="dpa-forward-dialog-modal"
            >
                <div className={styles.body} data-testid="dpa-forward-dialog">
                    {!link && (
                        <p id={confirmHintId} className={styles.validityNote}>
                            {t('dpaForward.dialog.confirmNeedsLink')}
                        </p>
                    )}
                    {/* The mail comes first: it is the worked example of what the
                    recipient receives. The link block below it is the
                    alternative for anyone who would rather share it themselves. */}
                    <div className={styles.emailSection}>
                        <h3 className={styles.sectionTitle}>{t('dpaForward.dialog.emailSectionTitle')}</h3>
                        <Form<RecipientFormValues>
                            form={form}
                            name="dpaForwardEmail"
                            layout="vertical"
                            requiredMark={false}
                            onFinish={submitEmail}
                            onValuesChange={() => {
                                if (sendState === 'failed') setSendState('idle');
                            }}
                            initialValues={{ recipientName: '', recipientEmail: '' }}
                        >
                            {/* Public onboarding lays name and address out together.
                                Authenticated forwarding offers only the address its
                                UserService request can actually deliver. */}
                            <FieldGrid minColumnWidth={240} maxColumns={2}>
                                {supportsRecipientName && (
                                    <MuiFormField name="recipientName" label={t('dpaForward.dialog.recipientName')} />
                                )}
                                <MuiFormField
                                    name="recipientEmail"
                                    label={t('dpaForward.dialog.recipientEmail')}
                                    type="email"
                                    rules={[
                                        {
                                            required: true,
                                            whitespace: true,
                                            message: t('tenantOnboarding.validation.required'),
                                        },
                                        { type: 'email', message: t('tenantOnboarding.validation.email') },
                                    ]}
                                />
                            </FieldGrid>

                            {sendState === 'sent' && sentTo && (
                                <Notify title={t('notify.title.dpa')} testId="dpa-forward-sent" severity="success">
                                    {t('dpaForward.dialog.sent', { email: sentTo })}
                                </Notify>
                            )}
                            {/* 502: the link exists — a warning, never an error. */}
                            {sendState === 'mail-failed' && (
                                <Notify
                                    title={t('notify.title.dpa')}
                                    testId="dpa-forward-mail-failed"
                                    severity="warning"
                                >
                                    {t('dpaForward.dialog.mailFailedLinkReady')}
                                </Notify>
                            )}
                            {sendState === 'failed' && (
                                <Notify title={t('notify.title.dpa')} testId="dpa-forward-send-failed" severity="error">
                                    {t(sendErrorKey)}
                                </Notify>
                            )}

                            {/* The section's own primary action: filled, and on the
                            trailing edge where the sheet's actions live. */}
                            <div className={styles.sendActions}>
                                <M3Button
                                    type="submit"
                                    variant="filled"
                                    loading={sendState === 'pending'}
                                    icon={<ForwardToInboxRounded fontSize="small" />}
                                >
                                    {/* After a successful send the same action reads as the
                                    repeat it now is — every further send spends another
                                    of the per-invite forwards, so it must not look like
                                    the first one was never made. */}
                                    {t(sentTo ? 'dpaForward.dialog.resend' : 'dpaForward.dialog.send')}
                                </M3Button>
                            </div>
                        </Form>

                        <div className={styles.preview}>
                            <DpaCanonicalMailPreview
                                surface={surface}
                                inviteToken={inviteToken}
                                tenantId={tenantId}
                                previewLabel={t('dpaForward.dialog.previewLabel')}
                            />
                        </div>
                    </div>

                    <div className={styles.linkSection} data-testid="dpa-forward-link-section">
                        {/* No link until one is asked for: every mint spends one of
                        the five that may be outstanding per onboarding (#712). */}
                        {linkState.kind === 'idle' && (
                            <div className={styles.linkIdle}>
                                <p className={styles.validityNote}>{t('dpaForward.dialog.linkIntro')}</p>
                                <M3Button variant="tonal" icon={<LinkRounded fontSize="small" />} onClick={requestLink}>
                                    {t('dpaForward.dialog.linkCreate')}
                                </M3Button>
                            </div>
                        )}

                        {linkState.kind === 'loading' && (
                            <p className={styles.linkPending} role="status">
                                {t('dpaForward.dialog.linkPending')}
                            </p>
                        )}

                        {linkState.kind === 'error' && (
                            <>
                                <Notify
                                    title={t('notify.title.dpa')}
                                    testId="dpa-forward-link-error"
                                    severity="error"
                                    actions={[{ label: t('dpaForward.dialog.linkRetry'), onClick: requestLink }]}
                                >
                                    {t(linkState.why)}
                                </Notify>
                                {/* The modal keeps Tab inside it and the pop-up sits outside: without this, closing the
                                    pop-up would leave no way to ask for the link again. The pop-up announces the event. */}
                                <HintText
                                    tone="error"
                                    actions={[{ label: t('dpaForward.dialog.linkRetry'), onClick: requestLink }]}
                                >
                                    {t(linkState.why)}
                                </HintText>
                            </>
                        )}

                        {link && (
                            <>
                                <CopyLinkRow value={link.signUrl} />
                                <p className={styles.validityNote} data-testid="dpa-forward-validity-note">
                                    {t('dpaForward.dialog.validityNote')}
                                </p>
                            </>
                        )}
                    </div>
                </div>
            </Modal>

            {/* The close guard: completing is offered first, closing anyway is the
            deliberate alternative. Escape/mask/X on the guard itself only puts
            the question away — the safe default is staying in the dialog. */}
            {closeGuardOpen && (
                <Modal
                    titleKey="dpaForward.closeGuard.title"
                    descriptionKey={
                        sentTo ? 'dpaForward.closeGuard.descriptionSent' : 'dpaForward.closeGuard.description'
                    }
                    descriptionKeyOptions={sentTo ? { email: sentTo } : undefined}
                    okLabelKey="dpaForward.closeGuard.complete"
                    cancelLabelKey="dpaForward.closeGuard.closeAnyway"
                    onConfirm={completeForward}
                    onClose={onClose}
                    onDismiss={() => setCloseGuardOpen(false)}
                    closable={false}
                    width={480}
                    zIndex={zIndex === undefined ? undefined : zIndex + 1}
                    wrapperTestId="dpa-forward-close-guard-modal"
                />
            )}
        </>
    );
};

export default DpaForwardDialog;
