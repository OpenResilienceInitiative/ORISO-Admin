import { useId, useMemo, useState, useEffect, useRef } from 'react';
import PersonOffOutlined from '@mui/icons-material/PersonOffOutlined';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Refresh from '@mui/icons-material/Refresh';
import { Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import routePathNames, { appURL } from '../../appConfig';
import { agencySetupLoginForInvite } from '../../constants/agencySetupContinuation';
import {
    CounsellorOnboardingClient,
    CounsellorTopicOption,
    createHttpCounsellorOnboardingClient,
} from '../../api/counsellorOnboarding/counsellorOnboarding';
import { M3Button } from '../../components/M3Button';
import { DialogButton, Modal } from '../../components/Modal';
import { FloatingLabelInput } from '../../components/FloatingLabelInput';
import { FloatingLabelSelect } from '../../components/FloatingLabelSelect';
import { InputChipPicker } from '../../components/InputChipPicker';
import { FilterChip } from '../../components/FilterChip';
import { M3Switch } from '../../components/M3Switch';
import { CounsellorAvatarField } from '../../components/CounsellorAvatarField';
import { AvatarPickerDialog } from '../../components/OnboardingDesign/AvatarPickerDialog';
import { CounsellorAvatarBlock } from '../../components/OnboardingDesign/CounsellorAvatarBlock';
import { LocalizedPasswordRuleChips } from '../../components/OnboardingDesign/LocalizedPasswordRuleChips';
import { TwoFactorSetup, TwoFactorSetupInlineError } from '../../components/TwoFactorSetup/TwoFactorSetup';
import { toBase32Secret } from '../../utils/totpSecret';
import { SALUTATION_KEYS } from '../../utils/salutationKeys';
import { SuccessCard } from '../../components/cards/SuccessCard';
import { passwordErrorKey, passwordFormRules, usernameErrorKey } from '../../utils/consultantCredentialRules';
import type { ServerErrorField } from '../../utils/userSaveErrorMessageKey';
import { LinkErrorState } from '../TenantOnboarding/LinkErrorState';
import { AccountStep } from '../TenantOnboarding/AccountStep';
import { DoneStep } from '../TenantOnboarding/DoneStep';
import {
    counsels,
    effectiveTopicPermission,
    isAgencyAdminInvite,
    suggestionFromInvite,
    useCounsellorOnboardingFlow,
} from './useCounsellorOnboardingFlow';
import styles from './styles.module.scss';
import { ReactComponent as CounsellorGlyph } from '../../resources/img/svg/navbar/users_active.svg';
import { Notify } from '../../components/Notify';
import { HintText } from '../../components/HintText';
import { OnboardingPictureField } from './OnboardingPictureField';

interface CounsellorOnboardingProps {
    inviteToken: string;
    /**
     * Backend seam — defaults to the real public UserService client
     * ({@link createHttpCounsellorOnboardingClient}); tests and Storybook
     * inject the stub here.
     */
    client?: CounsellorOnboardingClient;
}

const topicLabel = (topic: CounsellorTopicOption, fallbackPrefix: string) =>
    topic.name?.trim() ? topic.name : `${fallbackPrefix} ${topic.id}`;

/** Plain section heading + optional helper line, left-aligned, no icon. */
const Section = ({
    titleKey,
    hintKey,
    children,
}: {
    titleKey: string;
    hintKey?: string;
    children: React.ReactNode;
}) => {
    const { t } = useTranslation();
    return (
        <section className={styles.section} aria-labelledby={`${titleKey}-heading`}>
            <h2 id={`${titleKey}-heading`} className={styles.sectionTitle}>
                {t(titleKey)}
            </h2>
            {hintKey && <p className={styles.sectionHint}>{t(hintKey)}</p>}
            <div className={styles.fieldStack}>{children}</div>
        </section>
    );
};

/** The fields of this page the server can refuse, and where they are. */
const REFUSABLE_INPUTS: Partial<Record<ServerErrorField, string>> = {
    username: '[autocomplete="username"]',
    password: '[autocomplete="new-password"]',
};

/**
 * Public counsellor onboarding (#997): a counsellor invite link opens this
 * form instead of the generic app acceptance page. Since the owner review it
 * is ONE plain single-column form on every viewport — no cards, no
 * step-by-step flow: the field groups are separated by plain section
 * headings and there is exactly one submit at the end. Registration creates
 * the consultant through the SAME backend path as the normal admin form,
 * then the mandatory 2FA setup finishes the flow (resume contract identical
 * to the tenant-admin onboarding).
 */
export const CounsellorOnboarding = ({ inviteToken, client }: CounsellorOnboardingProps) => {
    const { t, i18n } = useTranslation();
    const alsoCounsellorId = useId();
    const navigate = useNavigate();
    const resolvedClient = useMemo(() => client ?? createHttpCounsellorOnboardingClient(), [client]);
    const {
        state,
        invite,
        data,
        submitError,
        fieldError,
        passwordRejection,
        pictureError,
        busy,
        retryLoad,
        topicLanguageError,
        retryTopicNames,
        updateAccount,
        updatePerson,
        updateNames,
        updateAvatar,
        updatePicture,
        updateAgency,
        setTopics,
        toggleTopic,
        setAlsoCounsellor,
        submitRegistration,
        submitAccountSetup,
        submitTwoFactorCode,
        sendTwoFactorEmail,
    } = useCounsellorOnboardingFlow(inviteToken, resolvedClient, i18n.resolvedLanguage ?? i18n.language);
    // Switching "Berät auch" off while founding an agency asks first.
    const [confirmNoCounselling, setConfirmNoCounselling] = useState(false);
    // The icon popup behind "Ändern" (#1274) and whether the invitee has replaced the suggested icon.
    const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
    const [avatarChanged, setAvatarChanged] = useState(false);
    const existingAccountSetup = invite?.onboardingPurpose === 'EXISTING_ACCOUNT_SETUP';
    // A refused value whose field is on this page is shown there once, with the keyboard on it.
    const wizardForm = useRef<HTMLFormElement>(null);
    const fieldErrorTarget = fieldError ? REFUSABLE_INPUTS[fieldError.field] : undefined;
    useEffect(() => {
        if (!fieldErrorTarget) return;
        const input = wizardForm.current?.querySelector<HTMLInputElement>(fieldErrorTarget);
        input?.scrollIntoView?.({ block: 'center' });
        input?.focus({ preventScroll: true });
    }, [fieldError, fieldErrorTarget]);
    const agencySetupDestination = agencySetupLoginForInvite(invite);

    if (state.phase === 'loading') {
        return (
            <div className={styles.wizard}>
                <div className={styles.loading} role="status" aria-label={t('counsellorOnboarding.loading')}>
                    <CircularProgress />
                </div>
            </div>
        );
    }

    if (state.phase === 'load-error') {
        // Transient resolve failure: NOT a dead link — offer a retry instead
        // of the terminal error states (#569 hardening, same as tenant flow).
        return (
            <div className={styles.wizard} data-testid="onboarding-load-error">
                <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 3 }}>
                    {t('counsellorOnboarding.loadError.title')}
                </Typography>
                <HintText tone="error" role="alert" style={{ marginBottom: 24 }}>
                    {t('counsellorOnboarding.loadError.description')}
                </HintText>
                <M3Button variant="filled" icon={<Refresh fontSize="small" />} onClick={retryLoad}>
                    {t('counsellorOnboarding.loadError.retry')}
                </M3Button>
            </div>
        );
    }

    if (state.phase === 'link-error') {
        return (
            <div className={styles.wizard}>
                <LinkErrorState reason={state.reason} />
            </div>
        );
    }

    // The account exists; only the photo did not take. Said once, next to the following step.
    const pictureNotice = pictureError && (
        <HintText role="status" data-testid="wizard-picture-notice">
            {t(`counsellorOnboarding.picture.${pictureError}Failed`)}
        </HintText>
    );

    if (state.phase === 'done') {
        // The persisted allocation origin survives registration and pending-2FA resume.
        // Joining an existing centre and unknown legacy origins retain normal completion.
        const agencyAdminRegistration = isAgencyAdminInvite(invite);
        const signIn = () => {
            if (agencyAdminRegistration) navigate(agencySetupDestination ?? routePathNames.login);
            else window.location.assign(`${appURL.replace(/\/$/, '')}/login`);
        };
        return (
            <div className={styles.wizard} data-testid={existingAccountSetup ? undefined : 'onboarding-done'}>
                {pictureNotice}
                {existingAccountSetup ? (
                    <DoneStep existingAccountSetup onLogin={signIn} />
                ) : (
                    <SuccessCard
                        audience={agencyAdminRegistration ? 'agencyAdmin' : 'counsellor'}
                        titleKey={agencySetupDestination ? 'counsellorOnboarding.agencySetup.title' : undefined}
                        subtitleKey={agencySetupDestination ? 'counsellorOnboarding.agencySetup.subtitle' : undefined}
                        finishKey={agencySetupDestination ? 'counsellorOnboarding.agencySetup.finish' : undefined}
                        onFinish={signIn}
                    />
                )}
            </div>
        );
    }

    if (state.phase === 'two-factor') {
        let error: TwoFactorSetupInlineError = null;
        if (submitError === 'two-factor-code') {
            error = 'invalid-code';
        } else if (submitError === 'two-factor') {
            error = 'service';
        }
        return (
            <div className={styles.wizard}>
                {pictureNotice}
                <TwoFactorSetup
                    context="onboarding"
                    appLink={
                        state.result.twoFactor?.secret
                            ? {
                                  secretBase32: toBase32Secret(state.result.twoFactor.secret),
                                  qrCodeBase64: state.result.twoFactor.qrCodeBase64,
                              }
                            : null
                    }
                    resumed={state.result.resumed}
                    busy={busy}
                    error={error}
                    titleKey="counsellorOnboarding.twoFactor.title"
                    descriptionKey="counsellorOnboarding.twoFactor.description"
                    defaultMethod={state.result.twoFactor?.defaultMethod}
                    methods={state.result.twoFactor?.methods}
                    email={invite?.recipientEmail}
                    onSendEmail={
                        state.result.twoFactor?.methods?.includes('EMAIL') && resolvedClient.sendTwoFactorEmail
                            ? sendTwoFactorEmail
                            : undefined
                    }
                    onVerifyEmail={(otp) => submitTwoFactorCode(otp, 'EMAIL')}
                    onVerify={submitTwoFactorCode}
                />
            </div>
        );
    }

    if (!invite) {
        return null;
    }

    if (existingAccountSetup) {
        return (
            <div className={styles.wizard}>
                <AccountStep
                    invite={invite}
                    busy={busy}
                    showRegistrationError={submitError === 'registration'}
                    passwordRejection={passwordRejection}
                    existingAccountSetup
                    passwordRules={passwordFormRules(t)}
                    onSubmit={submitAccountSetup}
                />
            </div>
        );
    }

    const { topics } = invite;
    const topicFallback = t('counsellorOnboarding.topics.fallbackLabel');
    // A reserved Beratungsstellen-ID (composer AUTO/free id): the agency does not
    // exist yet — the invitee names it and becomes its owner on registration.
    const createsAgency = invite.agencyExists === false;
    const singleNewAgencyTopic = createsAgency && invite.oneTopicPerAgencyEnabled === true;
    // Selectable = the invite's coverage (preselected) plus every active tenant
    // topic: the invitee drops preselected chips by their x and adds further
    // platform-defined topics via "+" (owner decision 2026-09-17).
    const hasCoverage = topics.length > 0;
    const selectableTopics = [...topics, ...(invite.availableTopics ?? [])].filter(
        (topic, index, all) => all.findIndex((other) => other.id === topic.id) === index,
    );
    const topicOptions = selectableTopics.map((topic) => ({
        value: topic.id,
        label: topicLabel(topic, topicFallback),
    }));
    // Without CREATE there is no "+": the invitee only picks among the agency's own topics.
    const topicPermission = effectiveTopicPermission(invite);
    const agencyTopicsOnly = topicPermission !== 'CREATE';
    const singleAgencyTopic = agencyTopicsOnly && topics.length === 1;
    const pickExactlyOne = topicPermission === 'NONE' && !singleAgencyTopic;
    // Emptiness is judged on the list this mode renders: without CREATE, only the agency's own topics.
    const renderedTopicCount = agencyTopicsOnly ? topics.length : selectableTopics.length;
    let topicHintKey: string | undefined;
    // Founding without counselling: the topics are the new agency's, not the person's.
    const foundsWithoutCounselling = createsAgency && !counsels(invite, data);
    if (renderedTopicCount === 0) {
        // No hint over an empty row — the alert below carries the explanation.
        topicHintKey = undefined;
    } else if (singleNewAgencyTopic) {
        topicHintKey = 'counsellorOnboarding.topics.pickOneHint';
    } else if (singleAgencyTopic) {
        topicHintKey = 'counsellorOnboarding.topics.fixedHint';
    } else if (pickExactlyOne) {
        topicHintKey = 'counsellorOnboarding.topics.pickOneHint';
    } else if (agencyTopicsOnly) {
        topicHintKey = 'counsellorOnboarding.topics.selectExistingHint';
    } else if (foundsWithoutCounselling) {
        topicHintKey = 'counsellorOnboarding.topics.agencyTopicsHint';
    } else {
        topicHintKey = hasCoverage ? 'counsellorOnboarding.topics.addHint' : 'counsellorOnboarding.topics.chooseHint';
    }

    // Shared consultant credential policy — identical to the normal admin
    // consultant form (utils/consultantCredentialRules): the form must never
    // accept a credential that form would reject.
    // The inviting admin suggested an icon (#1274): show it large with "Ändern" instead of the open picker.
    const hasSuggestedAvatar = suggestionFromInvite(invite).avatar.avatarKind != null;
    const iconName =
        data.avatar.avatarKind === 'ICON' && data.avatar.avatarId
            ? data.avatar.avatarId.charAt(0).toUpperCase() + data.avatar.avatarId.slice(1)
            : t('counsellorOnboarding.avatar.initials');
    const avatarBlockLabel = t(
        avatarChanged ? 'counsellorOnboarding.avatar.chosen' : 'counsellorOnboarding.avatar.suggested',
        { icon: iconName },
    );
    const usernameErrKey = usernameErrorKey(data.account.username);
    const passwordErrKey = passwordErrorKey(data.account.password);
    // An agency admin who does not counsel needs no counsellor profile,
    // but a founding one still gives the new agency at least one topic.
    const agencyAdmin = isAgencyAdminInvite(invite);
    const counselling = counsels(invite, data);
    const needsTopics = counselling || createsAgency;
    const topicsValid =
        (!needsTopics || data.topicIds.length > 0) && (!singleNewAgencyTopic || data.topicIds.length <= 1);
    const agencyValid = !createsAgency || data.agency.name.trim().length > 0;
    // Only what is still open, in the order of the page, each with the control that fixes it.
    const openItems = [
        usernameErrKey !== null && { labelKey: 'cards.advisorAccount.username', target: '[autocomplete="username"]' },
        passwordErrKey !== null && {
            labelKey: 'cards.advisorAccount.password',
            target: '[autocomplete="new-password"]',
        },
        !agencyValid && { labelKey: 'counsellorOnboarding.agency.name', target: '[autocomplete="organization"]' },
        !topicsValid && { labelKey: 'cards.focusTopics.title', target: '[data-open-item="topics"]' },
    ].filter((item): item is { labelKey: string; target: string } => Boolean(item));
    const canSubmit = openItems.length === 0 && !busy;
    // Field-specific inline errors appear while the field HAS content but
    // violates the policy; empty required fields are carried by the submit
    // hint instead of shouting at an untouched form.
    // A refusal from the server wins: it is about exactly what is in the field now.
    const serverError = (field: string) => (fieldError?.field === field ? t(fieldError.messageKey) : undefined);
    const usernameInlineError =
        serverError('username') ?? (data.account.username.length > 0 && usernameErrKey ? t(usernameErrKey) : undefined);
    const passwordInlineError =
        serverError('password') ?? (data.account.password.length > 0 && passwordErrKey ? t(passwordErrKey) : undefined);

    return (
        <form
            ref={wizardForm}
            className={styles.wizard}
            data-testid="counsellor-onboarding-form"
            noValidate
            onSubmit={(event) => {
                event.preventDefault();
                if (canSubmit) {
                    submitRegistration();
                    return;
                }
                const target = event.currentTarget.querySelector<HTMLElement>(openItems[0]?.target ?? 'form');
                // The topic step is a group: focus its first control.
                const control = target?.matches('input') ? target : target?.querySelector<HTMLElement>('button, input');
                control?.scrollIntoView?.({ block: 'center' });
                control?.focus({ preventScroll: true });
            }}
        >
            <header className={styles.pageHeader}>
                {/* Tonal badge with the counsellor glyph (the "Konten" mark of the admin
                    navigation) — tells the invitee at a glance which kind of account this
                    page creates, before the heading is read. */}
                <span className={styles.roleBadge} aria-hidden="true">
                    <CounsellorGlyph width={32} height={32} />
                </span>
                <Typography variant="h4" component="h1" className={styles.pageTitle} sx={{ fontWeight: 700, mb: 1 }}>
                    {agencyAdmin ? t('counsellorOnboarding.agencyAdminTitle') : t('counsellorOnboarding.title')}
                </Typography>
                <Typography color="text.secondary" className={styles.pageIntro} sx={{ mb: 1 }}>
                    {agencyAdmin ? t('counsellorOnboarding.agencyAdminIntro') : t('counsellorOnboarding.intro')}
                </Typography>
            </header>

            {agencyAdmin && (
                <Section
                    titleKey="counsellorOnboarding.alsoCounsellor.title"
                    hintKey="counsellorOnboarding.alsoCounsellor.hint"
                >
                    <div className={styles.switchRow}>
                        {/* Clicking the text toggles the switch; the switch itself carries the accessible name. */}
                        <label htmlFor={alsoCounsellorId} className={styles.switchLabel} aria-hidden="true">
                            {t('counsellorOnboarding.alsoCounsellor.label')}
                        </label>
                        <M3Switch
                            id={alsoCounsellorId}
                            checked={data.alsoCounsellor}
                            disabled={busy}
                            label={t('counsellorOnboarding.alsoCounsellor.label')}
                            onChange={(next) => {
                                // Founding without counselling is allowed, but the agency still
                                // needs a topic — say so before the switch goes off.
                                if (!next && createsAgency) {
                                    setConfirmNoCounselling(true);
                                    return;
                                }
                                setAlsoCounsellor(next);
                            }}
                        />
                    </div>
                </Section>
            )}

            <Section titleKey="cards.advisorAccount.title" hintKey="cards.advisorAccount.subtitle">
                <FloatingLabelInput
                    label={t('cards.advisorAccount.email')}
                    readOnly
                    disabled
                    value={invite.recipientEmail}
                    autoComplete="email"
                />
                <FloatingLabelInput
                    label={t('cards.advisorAccount.username')}
                    error={usernameInlineError !== undefined}
                    supportingText={usernameInlineError ?? t('cards.advisorAccount.usernameHint')}
                    value={data.account.username}
                    autoComplete="username"
                    onChange={(e) => updateAccount({ username: e.target.value })}
                />
                <FloatingLabelInput
                    label={t('cards.advisorAccount.password')}
                    component={Input.Password}
                    error={passwordInlineError !== undefined}
                    supportingText={passwordInlineError ?? t('cards.advisorAccount.passwordHint')}
                    value={data.account.password}
                    autoComplete="new-password"
                    onChange={(e) => updateAccount({ password: e.target.value })}
                />
                <LocalizedPasswordRuleChips password={data.account.password} />
            </Section>

            <Section titleKey="cards.personalInfo.title" hintKey="cards.personalInfo.subtitle">
                {/* Names come from the invite, read-only — corrections go through the admin. */}
                <FloatingLabelInput
                    label={t('cards.personalInfo.firstName')}
                    value={invite.firstName ?? ''}
                    readOnly
                    disabled
                />
                <FloatingLabelInput
                    label={t('cards.personalInfo.lastName')}
                    value={invite.lastName ?? ''}
                    readOnly
                    disabled
                />
                {counselling && (
                    <FloatingLabelSelect
                        label={t('cards.personalInfo.salutation')}
                        options={SALUTATION_KEYS.map((key) => ({
                            value: key,
                            label: t(`counselor.salutation.option.${key}`),
                        }))}
                        value={data.person.salutation}
                        onChange={(salutation) => updatePerson({ ...data.person, salutation })}
                        showSearch
                    />
                )}
                {counselling && (
                    <FloatingLabelInput
                        label={t('cards.personalInfo.position')}
                        value={data.person.position}
                        onChange={(e) => updatePerson({ ...data.person, position: e.target.value })}
                    />
                )}
                {counselling && (
                    <FloatingLabelInput
                        label={t('cards.personalInfo.jobTitle')}
                        allowClear
                        value={data.person.title}
                        onChange={(e) => updatePerson({ ...data.person, title: e.target.value })}
                    />
                )}
            </Section>

            {/*
              #1047: the avatar step is ON. Still one plain single-column section —
              the picker sits above the two names, exactly where the Figma card puts
              it. The own-picture upload is the following section (#1049).
            */}
            {counselling && (
                <Section titleKey="cards.avatarName.title" hintKey="cards.avatarName.subtitle">
                    {hasSuggestedAvatar ? (
                        <>
                            <CounsellorAvatarBlock
                                {...data.avatar}
                                displayName={data.names.publicName}
                                firstname={invite.firstName}
                                lastname={invite.lastName}
                                label={avatarBlockLabel}
                                changeLabel={t('counsellorOnboarding.avatar.change')}
                                onChange={() => setAvatarPickerOpen(true)}
                            />
                            {avatarPickerOpen && (
                                <AvatarPickerDialog
                                    value={data.avatar}
                                    displayName={data.names.publicName}
                                    firstname={invite.firstName}
                                    lastname={invite.lastName}
                                    title={t('counsellorOnboarding.avatar.pickerTitle')}
                                    description={t('counsellorOnboarding.avatar.pickerDescription')}
                                    cancelLabel={t('counsellorOnboarding.avatar.cancel')}
                                    confirmLabel={t('counsellorOnboarding.avatar.confirm')}
                                    onCancel={() => setAvatarPickerOpen(false)}
                                    onConfirm={(next) => {
                                        updateAvatar(next);
                                        setAvatarChanged(true);
                                        setAvatarPickerOpen(false);
                                    }}
                                />
                            )}
                        </>
                    ) : (
                        <CounsellorAvatarField
                            value={data.avatar}
                            onChange={updateAvatar}
                            displayName={data.names.publicName}
                            firstname={invite.firstName}
                            lastname={invite.lastName}
                        />
                    )}
                    <FloatingLabelInput
                        label={t('cards.avatarName.publicName')}
                        supportingText={t('cards.avatarName.publicNameHint')}
                        value={data.names.publicName}
                        onChange={(e) => updateNames({ ...data.names, publicName: e.target.value })}
                    />
                    <FloatingLabelInput
                        label={t('cards.avatarName.internalName')}
                        supportingText={t('cards.avatarName.internalNameHint')}
                        value={data.names.internalName}
                        onChange={(e) => updateNames({ ...data.names, internalName: e.target.value })}
                    />
                </Section>
            )}

            {counselling && (
                <Section titleKey="counsellorOnboarding.picture.title" hintKey="counsellorOnboarding.picture.subtitle">
                    <OnboardingPictureField value={data.picture} disabled={busy} onChange={updatePicture} />
                </Section>
            )}

            {createsAgency && (
                <Section
                    titleKey="counsellorOnboarding.agency.title"
                    hintKey={
                        agencySetupDestination
                            ? 'counsellorOnboarding.agency.adminSetupSubtitle'
                            : 'counsellorOnboarding.agency.subtitle'
                    }
                >
                    <FloatingLabelInput
                        label={t('counsellorOnboarding.agency.name')}
                        supportingText={t('counsellorOnboarding.agency.nameHint')}
                        value={data.agency.name}
                        maxLength={100}
                        autoComplete="organization"
                        onChange={(e) => updateAgency({ name: e.target.value })}
                    />
                </Section>
            )}

            {needsTopics && (
                <Section titleKey="cards.focusTopics.title" hintKey={topicHintKey}>
                    <div data-open-item="topics">
                        {topicLanguageError && (
                            <Notify
                                title={t('notify.title.onboarding')}
                                severity="error"
                                quietText={t('counsellorOnboarding.topics.languageError')}
                                actions={[
                                    { label: t('counsellorOnboarding.loadError.retry'), onClick: retryTopicNames },
                                ]}
                            >
                                {t('counsellorOnboarding.topics.languageError')}
                            </Notify>
                        )}
                        {/* eslint-disable-next-line no-nested-ternary -- three exclusive states, read top-down */}
                        {renderedTopicCount === 0 ? (
                            // Neither coverage nor tenant topics: say so instead of leaving a
                            // submit that can never be enabled.
                            <HintText data-testid="wizard-topics-none">
                                {t('counsellorOnboarding.topics.none')}
                            </HintText>
                        ) : agencyTopicsOnly ? (
                            <div
                                className={styles.topicChipRow}
                                role="group"
                                aria-label={t('cards.focusTopics.title')}
                                data-testid="wizard-agency-topics"
                            >
                                {topics.map((topic) => {
                                    const selected = data.topicIds.includes(topic.id);
                                    return (
                                        <FilterChip
                                            key={topic.id}
                                            label={topicLabel(topic, topicFallback)}
                                            selected={selected}
                                            disabled={singleAgencyTopic || busy}
                                            onChange={(next) => {
                                                if (pickExactlyOne) {
                                                    setTopics(next ? [topic.id] : []);
                                                } else {
                                                    toggleTopic(topic.id);
                                                }
                                            }}
                                        />
                                    );
                                })}
                            </div>
                        ) : (
                            <InputChipPicker
                                options={topicOptions}
                                value={data.topicIds}
                                onChange={setTopics}
                                maxSelected={singleNewAgencyTopic ? 1 : undefined}
                                addLabel={t('counsellorOnboarding.topics.add')}
                                removeLabel={(label) => t('counsellorOnboarding.topics.remove', { topic: label })}
                                ariaLabel={t('cards.focusTopics.title')}
                            />
                        )}
                    </div>
                </Section>
            )}

            {confirmNoCounselling && (
                <Modal
                    icon={<PersonOffOutlined />}
                    titleKey="counsellorOnboarding.alsoCounsellorOff.title"
                    contentKey="counsellorOnboarding.alsoCounsellorOff.body"
                    width={520}
                    // X, Escape and the mask keep counselling on — the safe way out.
                    onClose={() => setConfirmNoCounselling(false)}
                    footer={
                        <>
                            <DialogButton onClick={() => setConfirmNoCounselling(false)}>
                                {t('counsellorOnboarding.alsoCounsellorOff.keep')}
                            </DialogButton>
                            <DialogButton
                                primary
                                onClick={() => {
                                    setConfirmNoCounselling(false);
                                    setAlsoCounsellor(false);
                                }}
                            >
                                {t('counsellorOnboarding.alsoCounsellorOff.confirm')}
                            </DialogButton>
                        </>
                    }
                />
            )}

            <div className={styles.submitRow}>
                {submitError === 'topic-policy' && (
                    <Notify
                        title={t('notify.title.onboarding')}
                        testId="wizard-topic-policy-error"
                        severity="error"
                        quietText={t('message.error.ONE_TOPIC_PER_AGENCY')}
                    >
                        {t('message.error.ONE_TOPIC_PER_AGENCY')}
                    </Notify>
                )}
                {/* A field that is on the page says it itself (and gets the focus). */}
                {fieldError && !fieldErrorTarget && (
                    <Notify
                        title={t('notify.title.onboarding')}
                        testId="wizard-field-error"
                        severity="error"
                        quietText={t(fieldError.messageKey)}
                    >
                        {t(fieldError.messageKey)}
                    </Notify>
                )}
                {submitError === 'registration' && (
                    <Notify
                        title={t('notify.title.onboarding')}
                        testId="wizard-registration-error"
                        severity="error"
                        quietText={t('counsellorOnboarding.registrationError')}
                    >
                        {t('counsellorOnboarding.registrationError')}
                    </Notify>
                )}
                {!canSubmit && !busy && (
                    <Typography color="text.secondary" variant="body2" data-testid="wizard-submit-hint">
                        {t('counsellorOnboarding.submitMissing', {
                            items: openItems.map(({ labelKey }) => t(labelKey)).join(', '),
                        })}
                    </Typography>
                )}
                <M3Button type="submit" variant="filled" disabled={busy} loading={busy}>
                    {t('counsellorOnboarding.submit')}
                </M3Button>
            </div>
        </form>
    );
};
