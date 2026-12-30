import { useEffect, useId, useMemo, useState } from 'react';
import { Form } from 'antd';
import classNames from 'classnames';
import type { ValidateErrorEntity } from 'rc-field-form/lib/interface';
import DOMPurify from 'dompurify';
import Typography from '@mui/material/Typography';
import ArrowForward from '@mui/icons-material/ArrowForward';
import ForwardToInboxRounded from '@mui/icons-material/ForwardToInboxRounded';
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded';
import { useTranslation } from 'react-i18next';
import { DPA_CONSENT_ANCHOR_ID, DpaFormSection, focusDpaConsent } from '../../components/DpaLegalForm/DpaFormSection';
import { DpaLegalReader } from '../../components/DpaLegalForm/DpaLegalReader';
import { DpaForwardDialog } from '../../components/DpaForwardDialog/DpaForwardDialog';
import { M3Button } from '../../components/M3Button';
import { MuiFormField } from '../../components/mui/MuiFormField';
import { TraegerSenderFields } from '../../components/Tenants/TraegerSenderFields';
import { focusFirstInvalidField } from '../../utils/formErrorNavigation';
import { SUBDOMAINS_TECHNICALLY_FINISHED } from '../../config/subdomainFeature';
import { buildInternalSubdomain, newInternalSubdomainSuffix } from '../../utils/buildInternalSubdomain';
import { isValidSubdomain } from '../../utils/isValidSubdomain';
import { pickLegalContentLanguage } from '../../components/Tenants/LegalSettings/utils/legalContentLanguages';
import {
    DpaAcceptanceData,
    OrganisationData,
    TenantAdminOnboardingInviteDTO,
} from '../../api/tenantOnboarding/tenantOnboarding';
import { DpaForwardClient } from '../../api/tenantOnboarding/dpaForward';
import { WizardDpaForwardState } from './useTenantAdminOnboardingFlow';
import styles from './styles.module.scss';
import { Notify } from '../../components/Notify';
import { HintText } from '../../components/HintText';
import { maxLengthRules, SUBDOMAIN_MAX_LENGTH, TENANT_NAME_MAX_LENGTH } from '../../utils/formatRules';

interface OrganisationDpaStepProps {
    invite: TenantAdminOnboardingInviteDTO;
    /** Previously entered values when navigating back from the account step. */
    initialOrganisation: OrganisationData | null;
    initialDpa: DpaAcceptanceData | null;
    /** Declared delegation (#723) — the step renders the calm on-hold state. */
    forward: WizardDpaForwardState | null;
    /** The representative already confirmed (#1065) — no consent block, organisation data only. */
    confirmed?: boolean;
    /** Raw invite token — the only credential of the public forward endpoints. */
    inviteToken: string;
    forwardClient: DpaForwardClient;
    onForwarded: (forward: WizardDpaForwardState) => void;
    /** Why the server refused the subdomain on registration; shown on that field. */
    subdomainError?: string;
    onSubmit: (organisation: OrganisationData, dpa: DpaAcceptanceData | null) => void;
}

interface OrganisationDpaFormValues {
    name: string;
    subdomain: string;
    address: string;
    legalName?: string;
    contactEmail?: string;
    contactPhone?: string;
    signerName: string;
    signerPosition: string;
    signerEmail: string;
    signerOrganisation: string;
}

/** Why the last submit did not go through — surfaced AT the button (#594.6). */
type SubmitBlocker = 'fields' | 'consent' | 'dpa';

const BLOCKER_MESSAGE: Record<SubmitBlocker, string> = {
    fields: 'tenantOnboarding.validation.incomplete',
    consent: 'tenantOnboarding.dpa.acceptRequired',
    dpa: 'tenantOnboarding.dpa.unavailableBlocked',
};

/** Where "Ansehen" of a failed submit lands: the missing consent, the first invalid field, or the actions. */
const blockerJump = (blocker: SubmitBlocker, actionsId: string): string => {
    if (blocker === 'consent') return DPA_CONSENT_ANCHOR_ID;
    if (blocker === 'fields') return '[aria-invalid="true"]';
    return actionsId;
};

/**
 * antd prefixes the id of every bound control with the form name, and the
 * jump-to-the-invalid-field lookup resolves exactly that id — so the two must
 * agree. A name also keeps generic ids like `name`/`address` out of the public
 * page's global id space.
 */
const FORM_NAME = 'tenantOnboarding';

/** The optional sender block goes out only where something was entered. */
const enteredSenderFields = (values: OrganisationDpaFormValues) =>
    Object.fromEntries(
        (['legalName', 'contactEmail', 'contactPhone'] as const)
            .map((field) => [field, values[field]?.trim() ?? ''])
            .filter(([, value]) => value !== ''),
    ) as Pick<OrganisationData, 'legalName' | 'contactEmail' | 'contactPhone'>;

/**
 * Step 1 (#571): organisation master data plus the EXISTING DPA/AVV form —
 * the published DPA text (language -> HTML map, same storage format the legal
 * settings use) is rendered read-only through the canonical rich-text reader
 * with its chapter chips, and the signer fields mirror the established
 * `DpaSignature` shape (src/types/dpa.ts). No legal wording is authored here.
 *
 * A failed submit never dead-ends (#594.6): the reason appears next to the
 * button that was just pressed, and the flow jumps to whatever is missing —
 * the first invalid field, or the consent act.
 *
 * Forward path (#723, epic #722): an administrator who is not authorised to
 * sign delegates through the forward dialog. The step then flips to a calm
 * on-hold state — no signer fields, no consent — and the wizard continues
 * with the organisation data alone; the register call carries the forwarded
 * state instead of a self-signature.
 */
export const OrganisationDpaStep = ({
    invite,
    initialOrganisation,
    initialDpa,
    forward,
    confirmed = false,
    inviteToken,
    forwardClient,
    onForwarded,
    onSubmit,
    subdomainError,
}: OrganisationDpaStepProps) => {
    const { t, i18n } = useTranslation();
    const [form] = Form.useForm<OrganisationDpaFormValues>();
    const [dpaAccepted, setDpaAccepted] = useState(initialDpa?.accepted ?? false);
    const [acceptTouched, setAcceptTouched] = useState(false);
    const [submitBlocker, setSubmitBlocker] = useState<SubmitBlocker | null>(null);
    const [forwardDialogOpen, setForwardDialogOpen] = useState(false);
    const submitActionsId = useId();
    // Subdomains are not finished: the Träger never sees the field. TenantService still needs a
    // subdomain to create the Träger, so a technical one is built from the organisation name on submit.
    const [subdomainSuffix] = useState(newInternalSubdomainSuffix);

    useEffect(() => {
        if (!subdomainError) return;
        const errors = [subdomainError];
        form.setFields([{ name: 'subdomain', errors }]);
        focusFirstInvalidField([{ name: ['subdomain'], errors }], FORM_NAME);
    }, [subdomainError, form]);

    const dpaHtml = useMemo(
        () => DOMPurify.sanitize(pickLegalContentLanguage(invite.dpaContent, i18n.language)),
        [invite.dpaContent, i18n.language],
    );

    /**
     * The agreement did not load (no published content, no content for any
     * language, or everything stripped by the sanitiser). There is then no
     * text for the user to agree to, so the step cannot be completed at all —
     * `DpaFormSection` withholds the consent control and this refuses the
     * submit, mirroring `DpaBlocker`, which never offers a signature without
     * content either.
     */
    const dpaUnavailable = !dpaHtml;

    // `!= null` on purpose, not `!== null`: an omitted prop arrives as
    // `undefined`, and `undefined !== null` is true — a caller that simply
    // does not pass `forward` would silently render the on-hold state and
    // withhold the consent control.
    const forwarded = forward != null && !confirmed;
    // Forwarded or confirmed: either way this step carries no own consent act.
    const consentSettled = forwarded || confirmed;

    const onFinish = (values: OrganisationDpaFormValues) => {
        const organisation: OrganisationData = {
            name: values.name.trim(),
            subdomain: SUBDOMAINS_TECHNICALLY_FINISHED
                ? values.subdomain.trim()
                : buildInternalSubdomain(values.name, subdomainSuffix),
            address: values.address.trim(),
            ...enteredSenderFields(values),
        };
        if (consentSettled) {
            // The delegation (or the confirmation already given) replaces the
            // consent act; only the organisation data is submitted.
            setSubmitBlocker(null);
            onSubmit(organisation, null);
            return;
        }
        if (dpaUnavailable) {
            setSubmitBlocker('dpa');
            return;
        }
        if (!dpaAccepted) {
            setAcceptTouched(true);
            setSubmitBlocker('consent');
            focusDpaConsent();
            return;
        }
        setSubmitBlocker(null);
        onSubmit(organisation, {
            accepted: true,
            signerName: values.signerName.trim(),
            signerPosition: values.signerPosition.trim(),
            signerEmail: values.signerEmail.trim(),
            signerOrganisation: values.signerOrganisation.trim(),
        });
    };

    const onFinishFailed = ({ errorFields }: ValidateErrorEntity<OrganisationDpaFormValues>) => {
        // The consent state is part of "incomplete" as well — show its own
        // inline error from now on, whatever else is missing.
        setAcceptTouched(true);
        setSubmitBlocker(dpaUnavailable && !consentSettled ? 'dpa' : 'fields');
        // Actually move the viewport AND the caret to what is missing. antd's
        // own `scrollToField` silently did nothing here (#594.6 review).
        if (!focusFirstInvalidField(errorFields, FORM_NAME) && !consentSettled && !dpaAccepted) {
            focusDpaConsent();
        }
    };

    /**
     * The organisation master data (owner report 2026-08-19). It used to open
     * the step, above the agreement — three unnamed fields the user filled in
     * before ever seeing what they were signing. It now sits directly above
     * the signer block, under its own header, so the organisation and the
     * person signing for it read as one statement.
     *
     * `h3`: the page owns the h1, the step title the h2 — the outline must not
     * skip a level (WCAG 2.2 / axe `heading-order`).
     */
    const organisationSection = (
        <div className={styles.masterDataSection}>
            <h3 className={styles.sectionTitle} data-testid="organisation-master-data-title">
                {t('tenantOnboarding.organisation.masterDataTitle')}
            </h3>
            {/* Moved here from the top of the step: the reserved tenant id is
                explained where it is actually entered. Left above the agreement
                it sat ~800px and a whole contract away from the fields it
                describes. */}
            <Typography sx={{ mb: 2 }} color="text.secondary">
                {t('tenantOnboarding.organisation.description', { tenantId: invite.reservedTenantId })}
            </Typography>
            <div
                className={classNames(styles.fieldStack, {
                    [styles.fieldStackPaired]: SUBDOMAINS_TECHNICALLY_FINISHED,
                })}
            >
                <MuiFormField
                    name="name"
                    label={t('tenantOnboarding.organisation.name')}
                    rules={[
                        { required: true, whitespace: true, message: t('tenantOnboarding.validation.required') },
                        ...maxLengthRules(t, TENANT_NAME_MAX_LENGTH),
                    ]}
                />
                {SUBDOMAINS_TECHNICALLY_FINISHED && (
                    <MuiFormField
                        name="subdomain"
                        label={t('tenantOnboarding.organisation.subdomain')}
                        rules={[
                            { required: true, whitespace: true, message: t('tenantOnboarding.validation.required') },
                            {
                                validator: (_rule, value?: string) =>
                                    isValidSubdomain(value?.trim())
                                        ? Promise.resolve()
                                        : Promise.reject(new Error(t('tenantOnboarding.validation.subdomain'))),
                            },
                            ...maxLengthRules(t, SUBDOMAIN_MAX_LENGTH),
                        ]}
                    />
                )}
                <MuiFormField
                    name="address"
                    label={t('tenantOnboarding.organisation.address')}
                    rules={[{ required: true, whitespace: true, message: t('tenantOnboarding.validation.required') }]}
                />
            </div>
            {/* Optional sender block for the mail footer (Frank, 2026-09-23): entered where
                the address is, never required to continue. */}
            <div className={classNames(styles.fieldStack, styles.senderFields)}>
                <TraegerSenderFields />
            </div>
        </div>
    );

    return (
        <>
            <Form
                form={form}
                name={FORM_NAME}
                layout="vertical"
                requiredMark={false}
                onFinish={onFinish}
                onFinishFailed={onFinishFailed}
                onValuesChange={() => setSubmitBlocker(null)}
                initialValues={{
                    name: initialOrganisation?.name ?? '',
                    subdomain: initialOrganisation?.subdomain ?? '',
                    address: initialOrganisation?.address ?? '',
                    legalName: initialOrganisation?.legalName ?? '',
                    contactEmail: initialOrganisation?.contactEmail ?? '',
                    contactPhone: initialOrganisation?.contactPhone ?? '',
                    // Never seeded from the invite: that would imply the admin is the authorised
                    // representative (Frank, 2026-09-25).
                    signerName: initialDpa?.signerName ?? '',
                    signerPosition: initialDpa?.signerPosition ?? '',
                    signerEmail: initialDpa?.signerEmail ?? '',
                    // The slot is a free note now, not the organisation name — seeding it
                    // from the field three rows up is exactly the duplication that went.
                    signerOrganisation: initialDpa?.signerOrganisation ?? '',
                }}
            >
                {/* The step subtitle stays here: it titles the STEP. The sentence
                    that explains the reserved id moved down to the master-data
                    block, because it describes the fields, not the step — owner
                    note on the *2 screenshot, 2026-08-19. */}
                <Typography variant="h5" component="h2" sx={{ fontWeight: 700, mb: 2 }}>
                    {t('tenantOnboarding.organisation.title')}
                </Typography>
                <div className={styles.dpaBlock}>
                    {confirmed && (
                        <>
                            <HintText
                                title={t('tenantOnboarding.dpa.confirmed.title')}
                                role="status"
                                data-testid="dpa-confirmed-notice"
                                style={{ marginBottom: 16 }}
                            >
                                {t('tenantOnboarding.dpa.confirmed.description')}
                            </HintText>
                            {organisationSection}
                        </>
                    )}
                    {forwarded && (
                        <>
                            {/* On hold, not an error (#723): the delegation IS the
                                valid completion of this step; the agreement stays
                                readable while the signer fields and the consent
                                act are withdrawn. */}
                            <HintText role="status" data-testid="dpa-forwarded-notice" style={{ marginBottom: 16 }}>
                                {t('tenantOnboarding.dpa.forwarded.notice')}
                            </HintText>
                            {!dpaUnavailable && (
                                <DpaLegalReader
                                    html={dpaHtml}
                                    label={t('tenantOnboarding.dpa.title')}
                                    // Same block, same reason as the signing
                                    // branch below (owner report 2026-08-18,
                                    // H3/I2): the on-hold view states the
                                    // agreement in its own alert, so the
                                    // reader card must not repeat icon, title
                                    // and info line.
                                    hideHeader
                                    contentLanguage={i18n.language}
                                />
                            )}
                            {organisationSection}
                            <div className={styles.forwardOnHold} data-testid="dpa-forwarded-onhold">
                                <HourglassTopRounded aria-hidden className={styles.forwardOnHoldIcon} />
                                <div>
                                    <p className={styles.forwardOnHoldTitle}>
                                        {t('tenantOnboarding.dpa.forwarded.title')}
                                    </p>
                                    <p className={styles.forwardOnHoldText}>
                                        {t('tenantOnboarding.dpa.forwarded.description')}
                                    </p>
                                    {forward?.recipientEmail && (
                                        <p className={styles.forwardOnHoldText} data-testid="dpa-forwarded-sent-to">
                                            {t('tenantOnboarding.dpa.forwarded.sentTo', {
                                                email: forward.recipientEmail,
                                            })}
                                        </p>
                                    )}
                                    {forward?.mailFailed && (
                                        <p className={styles.forwardOnHoldText} data-testid="dpa-forwarded-mail-failed">
                                            {t('tenantOnboarding.dpa.forwarded.mailFailed')}
                                        </p>
                                    )}
                                    <M3Button
                                        variant="text"
                                        icon={<ForwardToInboxRounded fontSize="small" />}
                                        onClick={() => setForwardDialogOpen(true)}
                                    >
                                        {t('tenantOnboarding.dpa.forwarded.showLink')}
                                    </M3Button>
                                </div>
                            </div>
                        </>
                    )}
                    {!consentSettled && (
                        <>
                            <DpaFormSection
                                dpaHtml={dpaHtml}
                                // The backend distinguishes "operator published
                                // nothing" from "our own read of it failed"
                                // (#dpaUnavailableReason). Passing it through is
                                // the whole point: the two states look identical
                                // on this page but need opposite remedies.
                                unavailableReason={invite.dpaUnavailableReason}
                                textLabel={t('tenantOnboarding.dpa.title')}
                                // Owner annotation 2026-08-18 (I2): the reader's own icon +
                                // title + info line goes in this view — mirrors DpaBlocker,
                                // which withholds the same block for the same reason
                                // (H3, same block, the "reader modal" this card becomes
                                // when maximized).
                                hideTextHeader
                                beforeSignerFields={organisationSection}
                                signerHeadingLevel={3}
                                accepted={dpaAccepted}
                                acceptTouched={acceptTouched}
                                onAcceptedChange={(value) => {
                                    // Belt and braces: the control is not rendered without
                                    // an agreement, so this cannot fire — and if a future
                                    // host ever renders one, it still cannot set consent.
                                    if (dpaUnavailable) return;
                                    setDpaAccepted(value);
                                    setAcceptTouched(true);
                                    if (value) setSubmitBlocker(null);
                                }}
                            />
                            {/* The second path (#723): visible without completing the
                                signature form, directly below the consent act. */}
                            <div className={styles.forwardAction}>
                                <M3Button
                                    variant="text"
                                    icon={<ForwardToInboxRounded fontSize="small" />}
                                    onClick={() => setForwardDialogOpen(true)}
                                >
                                    {t('dpaForward.action.notAuthorised')}
                                </M3Button>
                            </div>
                        </>
                    )}
                </div>

                {submitBlocker && (
                    <Notify
                        title={t('notify.title.dpa')}
                        testId="onboarding-submit-error"
                        severity="error"
                        // "Ansehen" lands on what has to be fixed, not on the editor's maximize button.
                        jump={blockerJump(submitBlocker, submitActionsId)}
                    >
                        {t(BLOCKER_MESSAGE[submitBlocker])}
                    </Notify>
                )}

                <div id={submitActionsId} className={styles.actions}>
                    {/* Every action on these surfaces carries its icon — the
                        blocker's do, so the primary here must too (#594 review). */}
                    <M3Button type="submit" variant="filled" block icon={<ArrowForward fontSize="small" />}>
                        {t('tenantOnboarding.continue')}
                    </M3Button>
                </div>
            </Form>

            {forwardDialogOpen && (
                <DpaForwardDialog
                    forward={(request) => forwardClient.forward(inviteToken, request)}
                    inviteToken={inviteToken}
                    onClose={() => setForwardDialogOpen(false)}
                    onForwarded={({ link, recipientEmail, mailFailed }) => {
                        setForwardDialogOpen(false);
                        onForwarded({
                            signUrl: link.signUrl,
                            expiresAt: link.expiresAt,
                            recipientEmail,
                            mailFailed,
                        });
                    }}
                />
            )}
        </>
    );
};
