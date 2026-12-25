import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeLanguage } from '../../utils/language';
import { OnboardingFieldError } from '../../api/onboardingFieldError';
import { resolveUserSaveFieldError, type ServerFieldError } from '../../utils/userSaveErrorMessageKey';
import { type CounsellorAvatarValue, normaliseAvatarValue } from '../../utils/counsellorAvatar';
import {
    AccountSetupPasswordError,
    AccountSetupPasswordRejection,
    completeExistingAccountSetup,
} from '../../api/tenantOnboarding/tenantOnboarding';
import {
    CounsellorOnboardingClient,
    CounsellorOnboardingInviteDTO,
    CounsellorRegistrationRequest,
    CounsellorTopicPermission,
    InviteLinkError,
    InviteLinkErrorReason,
    OnboardingTwoFactorMethod,
    OnboardingTwoFactorSetup,
    TwoFactorCodeInvalidError,
} from '../../api/counsellorOnboarding/counsellorOnboarding';

/**
 * Data the 2FA step runs on. `twoFactor` is `null` when a resumed link did not
 * re-issue the setup material — the step then renders verify-only.
 */
export interface CounsellorTwoFactorStepData {
    twoFactor: OnboardingTwoFactorSetup | null;
    /** True when the step was entered by resuming a consumed-but-2FA-pending link. */
    resumed: boolean;
}

/**
 * Flow state of the public counsellor onboarding wizard (#997). Same contract
 * as the tenant-admin flow (`useTenantAdminOnboardingFlow`):
 *
 * - `link-error` is terminal (consumed/revoked/expired/unknown links render a
 *   distinct error state; a dead link can never be resubmitted).
 * - `load-error` is NOT terminal — transient resolve failures retry.
 * - Resume: `phase: PENDING_2FA_ACTIVATION` re-enters directly at the 2FA step.
 * - A registration answering `phase: COMPLETED` (waived 2FA gate) skips the
 *   2FA step and lands on `done` directly.
 */
export type CounsellorOnboardingState =
    | { phase: 'loading' }
    | { phase: 'load-error' }
    | { phase: 'link-error'; reason: InviteLinkErrorReason }
    | { phase: 'form' }
    | { phase: 'two-factor'; result: CounsellorTwoFactorStepData }
    | { phase: 'done' };

/** Which submit failed retryably; link-death is modelled in the state instead. */
export type CounsellorOnboardingSubmitError = 'registration' | 'topic-policy' | 'two-factor-code' | 'two-factor' | null;

/**
 * Issue #1049: the photo is stored AFTER the account exists, so a refused photo must never take
 * the created account down with it. A failure is reported next to the following step instead, and
 * the counsellor can add the photo later from their profile.
 */
export type CounsellorOnboardingPictureError = 'upload' | 'scanUnavailable' | 'visibility' | 'skipped' | null;

/** Everything the wizard collects across its form steps. */
export interface CounsellorWizardData {
    account: { username: string; password: string };
    person: { salutation?: string; position: string; title: string };
    names: { publicName: string; internalName: string };
    /** #1046/#1047: the avatar step is on. Empty = no choice made yet. */
    avatar: CounsellorAvatarValue;
    /** Issue #1049: the counsellor's own photo, internal unless they publish it. */
    picture: { file: File | null; publicToAdviceSeekers: boolean };
    topicIds: number[];
    /** Only collected when the invite creates a new agency (`invite.agencyExists === false`). */
    agency: { name: string };
    /** Agency-admin invites only: "Berät auch", prefilled with the inviter's proposal. */
    alsoCounsellor: boolean;
}

const EMPTY_DATA: CounsellorWizardData = {
    account: { username: '', password: '' },
    person: { salutation: undefined, position: '', title: '' },
    names: { publicName: '', internalName: '' },
    avatar: {},
    picture: { file: null, publicToAdviceSeekers: false },
    topicIds: [],
    agency: { name: '' },
    alsoCounsellor: true,
};

/** An agency-admin invite runs this wizard with the "Berät auch" switch. */
export const isAgencyAdminInvite = (invite: Pick<CounsellorOnboardingInviteDTO, 'targetRole'> | null | undefined) =>
    invite?.targetRole === 'AGENCY_ADMIN';

/** Whether the invitee ends up counselling: always for a counsellor invite, by choice for an agency admin. */
export const counsels = (
    invite: CounsellorOnboardingInviteDTO | null,
    data: Pick<CounsellorWizardData, 'alsoCounsellor'>,
) => !isAgencyAdminInvite(invite) || data.alsoCounsellor;

/** An agency admin always gets CREATE: they administer or found the agency and bring its topics. */
export const effectiveTopicPermission = (
    invite: Pick<CounsellorOnboardingInviteDTO, 'targetRole' | 'topicPermission'>,
): CounsellorTopicPermission => (invite.targetRole === 'AGENCY_ADMIN' ? 'CREATE' : invite.topicPermission ?? 'CREATE');

/**
 * What the inviting admin suggested (#1274). A missing or unknown kind means no
 * suggestion; `PICTURE` is not offered by the wizard yet, so it is not adopted.
 */
export const suggestionFromInvite = (
    invite: Pick<CounsellorOnboardingInviteDTO, 'avatarKind' | 'avatarId' | 'displayName'>,
): { avatar: CounsellorAvatarValue; displayName: string } => {
    const displayName = (invite.displayName ?? '').trim();
    const { avatarKind, avatarId } = invite;
    if (avatarKind === 'ICON' && avatarId?.trim()) {
        return { avatar: { avatarKind: 'ICON', avatarId: avatarId.trim() }, displayName };
    }
    if (avatarKind === 'INITIALS' || avatarKind === 'ICON') {
        return { avatar: { avatarKind: 'INITIALS', avatarId: '' }, displayName };
    }
    return { avatar: {}, displayName };
};

/** `CREATE` preselects the whole coverage; otherwise a lone agency topic or the assigned department. */
export const initialTopicSelection = (invite: CounsellorOnboardingInviteDTO): number[] => {
    const coverage = invite.topics.map((topic) => topic.id);
    if (effectiveTopicPermission(invite) === 'CREATE') {
        return coverage;
    }
    if (coverage.length === 1) {
        return coverage;
    }
    return invite.departmentId != null && coverage.includes(invite.departmentId) ? [invite.departmentId] : [];
};

/** Single source: the shared consultant credential policy (also used by the admin form). */
export { PASSWORD_MIN_LENGTH as MIN_PASSWORD_LENGTH } from '../../utils/consultantCredentialRules';

export const useCounsellorOnboardingFlow = (
    inviteToken: string,
    client: CounsellorOnboardingClient,
    language = 'de',
) => {
    const topicLanguage = normalizeLanguage(language) ?? 'de';
    const loadedTopics = useRef<{ token: string; language: string } | null>(null);
    const [topicLanguageError, setTopicLanguageError] = useState(false);
    const [topicNamesAttempt, setTopicNamesAttempt] = useState(0);
    const [state, setState] = useState<CounsellorOnboardingState>({ phase: 'loading' });
    const [invite, setInvite] = useState<CounsellorOnboardingInviteDTO | null>(null);
    const [data, setData] = useState<CounsellorWizardData>(EMPTY_DATA);
    const [submitError, setSubmitError] = useState<CounsellorOnboardingSubmitError>(null);
    // The server refused the chosen password (existing-account setup); the link stays usable.
    const [passwordRejection, setPasswordRejection] = useState<AccountSetupPasswordRejection | null>(null);
    // The server refused one value: shown on that field until it is edited.
    const [fieldError, setFieldError] = useState<ServerFieldError | null>(null);
    const [pictureError, setPictureError] = useState<CounsellorOnboardingPictureError>(null);
    const [busy, setBusy] = useState(false);
    // Bumping re-runs the resolve effect — the retry for transient load failures.
    const [loadAttempt, setLoadAttempt] = useState(0);

    // Read through refs inside the async submits so a stale closure can never
    // resubmit a flow that has meanwhile hit a terminal state, and an
    // in-flight submit can never be doubled by a second click.
    const stateRef = useRef(state);
    stateRef.current = state;
    const busyRef = useRef(false);
    const inviteTokenRef = useRef(inviteToken);
    inviteTokenRef.current = inviteToken;
    // A token may change A → B → A while a request is pending; identity alone
    // cannot tell that the original flow is gone.
    const twoFactorGenerationRef = useRef({ token: inviteToken, generation: 0 });
    if (twoFactorGenerationRef.current.token !== inviteToken) {
        twoFactorGenerationRef.current = {
            token: inviteToken,
            generation: twoFactorGenerationRef.current.generation + 1,
        };
    }
    useEffect(() => {
        busyRef.current = false;
        setBusy(false);
        setSubmitError(null);
        setFieldError(null);
        setPasswordRejection(null);
    }, [inviteToken]);
    // Submits read the freshest collected data through a ref — the callbacks
    // stay stable while every keystroke updates `data`.
    const dataRef = useRef(data);
    dataRef.current = data;
    const inviteRef = useRef(invite);
    inviteRef.current = invite;

    useEffect(() => {
        let cancelled = false;

        if (!inviteToken) {
            setState({ phase: 'link-error', reason: 'INVALID' });
            return undefined;
        }

        setState({ phase: 'loading' });
        setTopicLanguageError(false);
        loadedTopics.current = null;
        const requestedLanguage = topicLanguage;
        client
            .getOnboardingInvite(inviteToken)
            .then((loaded) => {
                if (cancelled) return;
                loadedTopics.current = { token: inviteToken, language: requestedLanguage };
                setInvite(loaded);
                if (loaded.onboardingPurpose === 'EXISTING_ACCOUNT_SETUP') {
                    // The server bound the identity already; profile, topics and public TOTP stay untouched.
                    setData(EMPTY_DATA);
                    setSubmitError(null);
                    setState({ phase: 'form' });
                    return;
                }
                if (loaded.phase === 'PENDING_2FA_ACTIVATION') {
                    // Resume (#569 contract): the registration already
                    // happened; only the 2FA activation is open.
                    setState({
                        phase: 'two-factor',
                        result: { twoFactor: loaded.twoFactor ?? null, resumed: true },
                    });
                    return;
                }
                // Every resolve starts from a clean sheet: a token switch must not
                // carry a previous invite's topics or agency name into this one.
                // The invite's coverage arrives preselected (owner decision
                // 2026-09-17): the invitee removes chips or adds further tenant
                // topics instead of starting from an empty selection.
                const suggestion = suggestionFromInvite(loaded);
                setData({
                    ...EMPTY_DATA,
                    // The inviting admin's icon and name (#1274); null = as before, initials and empty name.
                    avatar: suggestion.avatar,
                    names: { ...EMPTY_DATA.names, publicName: suggestion.displayName },
                    topicIds: initialTopicSelection(loaded),
                    // The inviter's proposal; the backend default is "also counsels".
                    alsoCounsellor: loaded.alsoCounsellor ?? true,
                });
                setState({ phase: 'form' });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof InviteLinkError) {
                    setState({ phase: 'link-error', reason: error.reason });
                    return;
                }
                // Transient failure (network, 5xx): retryable, NOT "invalid".
                setState({ phase: 'load-error' });
            });

        return () => {
            cancelled = true;
        };
        // The invite is resolved once per token/attempt; the client is stable by contract.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inviteToken, loadAttempt]);

    // A locale change refreshes labels without resetting the form, while still
    // honouring terminal/resumed invite states. Re-running the initial resolve
    // would erase the account, avatar, names and topic selection already entered.
    useEffect(() => {
        let cancelled = false;
        setTopicLanguageError(false);
        if (
            state.phase !== 'form' ||
            busy ||
            loadedTopics.current?.token !== inviteToken ||
            loadedTopics.current.language === topicLanguage
        ) {
            return undefined;
        }
        client
            .getOnboardingInvite(inviteToken)
            .then((localized) => {
                if (cancelled || stateRef.current.phase !== 'form' || busyRef.current) return;
                if (localized.phase === 'PENDING_2FA_ACTIVATION') {
                    setState({
                        phase: 'two-factor',
                        result: { twoFactor: localized.twoFactor ?? null, resumed: true },
                    });
                    return;
                }
                const names = new Map(
                    [...localized.topics, ...(localized.availableTopics ?? [])].map((topic) => [topic.id, topic]),
                );
                loadedTopics.current = { token: inviteToken, language: topicLanguage };
                setInvite((current) => {
                    if (!current || cancelled) return current;
                    const localize = (topic: CounsellorOnboardingInviteDTO['topics'][number]) => {
                        const translated = names.get(topic.id);
                        return translated ? { ...topic, name: translated.name } : topic;
                    };
                    return {
                        ...current,
                        topics: current.topics.map(localize),
                        availableTopics: current.availableTopics?.map(localize),
                    };
                });
            })
            .catch((error: unknown) => {
                if (cancelled || stateRef.current.phase !== 'form' || busyRef.current) return;
                if (error instanceof InviteLinkError) {
                    setState({ phase: 'link-error', reason: error.reason });
                    return;
                }
                setTopicLanguageError(true);
            });
        return () => {
            cancelled = true;
        };
    }, [client, inviteToken, topicLanguage, topicNamesAttempt, state.phase, busy]);

    const retryTopicNames = useCallback(() => {
        setTopicNamesAttempt((attempt) => attempt + 1);
    }, []);

    const retryLoad = useCallback(() => {
        if (stateRef.current.phase !== 'load-error') {
            return;
        }
        setLoadAttempt((attempt) => attempt + 1);
    }, []);

    const updateAccount = useCallback((patch: Partial<CounsellorWizardData['account']>) => {
        setFieldError((current) => (current && current.field in patch ? null : current));
        setData((current) => ({ ...current, account: { ...current.account, ...patch } }));
    }, []);

    const updatePerson = useCallback((patch: Partial<CounsellorWizardData['person']>) => {
        setData((current) => ({ ...current, person: { ...current.person, ...patch } }));
    }, []);

    const updateNames = useCallback((patch: Partial<CounsellorWizardData['names']>) => {
        setData((current) => ({ ...current, names: { ...current.names, ...patch } }));
    }, []);

    const updatePicture = useCallback((patch: Partial<CounsellorWizardData['picture']>) => {
        setData((current) => ({ ...current, picture: { ...current.picture, ...patch } }));
    }, []);

    const updateAvatar = useCallback((avatar: CounsellorAvatarValue) => {
        setData((current) => ({ ...current, avatar }));
    }, []);

    const updateAgency = useCallback((patch: Partial<CounsellorWizardData['agency']>) => {
        setData((current) => ({ ...current, agency: { ...current.agency, ...patch } }));
    }, []);

    const setAlsoCounsellor = useCallback((alsoCounsellor: boolean) => {
        setData((current) => ({ ...current, alsoCounsellor }));
    }, []);

    /** Replaces the whole selection — the multi-select reports its full value on every change. */
    const setTopics = useCallback((topicIds: number[]) => {
        setData((current) => ({ ...current, topicIds }));
    }, []);

    const toggleTopic = useCallback((topicId: number) => {
        setData((current) => ({
            ...current,
            topicIds: current.topicIds.includes(topicId)
                ? current.topicIds.filter((id) => id !== topicId)
                : [...current.topicIds, topicId],
        }));
    }, []);

    const failFlow = (error: unknown, retryable: Exclude<CounsellorOnboardingSubmitError, null>) => {
        if (error instanceof InviteLinkError) {
            setState({ phase: 'link-error', reason: error.reason });
            return;
        }
        setSubmitError(retryable);
    };

    const storePicture = useCallback(
        async (picture: CounsellorWizardData['picture']) => {
            if (!picture.file) return;
            try {
                await client.uploadOnboardingPicture(inviteToken, picture.file);
            } catch (error) {
                if (error instanceof InviteLinkError) throw error;
                // The virus scanner is down (503): say so, so nobody retries a "broken" photo.
                setPictureError(
                    error instanceof Error && error.message === 'PICTURE_SCAN_UNAVAILABLE'
                        ? 'scanUnavailable'
                        : 'upload',
                );
                return;
            }
            if (!picture.publicToAdviceSeekers) return;
            try {
                await client.setOnboardingPictureVisibility(inviteToken, false);
            } catch (error) {
                if (error instanceof InviteLinkError) throw error;
                // The photo is stored and safely internal; only publishing it did not take.
                setPictureError('visibility');
            }
        },
        [client, inviteToken],
    );

    const submitRegistration = useCallback(async () => {
        if (
            stateRef.current.phase !== 'form' ||
            busyRef.current ||
            inviteRef.current?.onboardingPurpose === 'EXISTING_ACCOUNT_SETUP'
        ) {
            return;
        }
        busyRef.current = true;
        setBusy(true);
        setSubmitError(null);
        setFieldError(null);
        setPictureError(null);
        let sent: CounsellorRegistrationRequest['account'] | undefined;
        try {
            const { account, person, names, avatar, topicIds, agency, alsoCounsellor } = dataRef.current;
            const agencyAdmin = isAgencyAdminInvite(inviteRef.current);
            // An agency admin who does not counsel gets a login only: no consultant profile.
            const withProfile = !agencyAdmin || alsoCounsellor;
            // Normalises a half choice away; `{}` (no choice) sends no avatar block at all.
            const { avatarKind, avatarId } = normaliseAvatarValue(avatar);
            const createsAgency = inviteRef.current?.agencyExists === false;
            // A founding admin gives the new agency its topics even without counselling:
            // the counsellors queued for it pick from them.
            const withTopics = withProfile || createsAgency;
            const request: CounsellorRegistrationRequest = {
                account: { username: account.username.trim(), password: account.password },
                person: withProfile
                    ? {
                          salutation: person.salutation,
                          position: person.position.trim() || undefined,
                          title: person.title.trim() || undefined,
                      }
                    : {},
                names: withProfile
                    ? {
                          publicName: names.publicName.trim() || undefined,
                          internalDisplayName: names.internalName.trim() || undefined,
                      }
                    : {},
                ...(withProfile && avatarKind
                    ? { avatar: { kind: avatarKind, ...(avatarId ? { id: avatarId } : {}) } }
                    : {}),
                topicIds: withTopics ? topicIds : [],
                ...(agencyAdmin ? { alsoCounsellor } : {}),
                // Present only for a reserved (not yet existing) agency — the
                // backend rejects the field for an existing one.
                ...(createsAgency ? { agency: { name: agency.name.trim() } } : {}),
            };
            sent = request.account;
            const result = await client.registerCounsellor(inviteToken, request);
            // Picture routes use the raw invite token. A COMPLETED registration has already
            // consumed that token, so uploading here would replace success with CONSUMED.
            // Only a profile owner has a photo: an agency admin without a counselling profile
            // never sees the picture section, so a leftover file is never sent.
            const picture = withProfile ? dataRef.current.picture : { file: null, publicToAdviceSeekers: false };
            if (result.phase === 'PENDING_2FA_ACTIVATION') {
                await storePicture(picture);
                setState({
                    phase: 'two-factor',
                    result: { twoFactor: result.twoFactor, resumed: false },
                });
                return;
            }
            // The invite is already consumed: the photo cannot be stored through it any more.
            if (picture.file) setPictureError('skipped');
            setState({ phase: 'done' });
        } catch (error) {
            if (error instanceof Error && error.message === 'ONE_TOPIC_PER_AGENCY') {
                setInvite((current) => (current ? { ...current, oneTopicPerAgencyEnabled: true } : current));
                setSubmitError('topic-policy');
            } else if (error instanceof OnboardingFieldError) {
                const refused = resolveUserSaveFieldError(error.reason, { canReassignExistingEmail: true });
                const { username, password } = dataRef.current.account;
                // A credential edited meanwhile is not the one the server refused.
                const edited =
                    (refused?.field === 'username' && username.trim() !== sent?.username) ||
                    (refused?.field === 'password' && password !== sent?.password);
                if (edited) setSubmitError('registration');
                else setFieldError(refused);
            } else {
                failFlow(error, 'registration');
            }
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    }, [client, inviteToken, storePicture]);

    const submitAccountSetup = useCallback(
        async (password: string) => {
            if (
                stateRef.current.phase !== 'form' ||
                busyRef.current ||
                inviteRef.current?.onboardingPurpose !== 'EXISTING_ACCOUNT_SETUP'
            ) {
                return;
            }
            busyRef.current = true;
            setBusy(true);
            setSubmitError(null);
            setPasswordRejection(null);
            try {
                await completeExistingAccountSetup(inviteToken, password);
                if (inviteTokenRef.current === inviteToken) {
                    setState({ phase: 'done' });
                }
            } catch (error) {
                if (inviteTokenRef.current !== inviteToken) {
                    // A different link is shown meanwhile; this answer belongs to the old one.
                } else if (error instanceof AccountSetupPasswordError) {
                    setPasswordRejection(error.rejection);
                } else {
                    failFlow(error, 'registration');
                }
            } finally {
                busyRef.current = false;
                setBusy(false);
            }
        },
        [inviteToken],
    );

    const sendTwoFactorEmail = useCallback(async () => {
        const { current } = stateRef;
        if (
            inviteTokenRef.current !== inviteToken ||
            current.phase !== 'two-factor' ||
            busyRef.current ||
            !current.result.twoFactor?.methods?.includes('EMAIL') ||
            !client.sendTwoFactorEmail
        ) {
            throw new Error('Email second-factor setup is not available');
        }
        const { generation } = twoFactorGenerationRef.current;
        busyRef.current = true;
        setBusy(true);
        setSubmitError(null);
        try {
            await client.sendTwoFactorEmail(inviteToken);
            if (twoFactorGenerationRef.current.generation !== generation) {
                throw new Error('The onboarding link changed during email setup');
            }
        } catch (error) {
            if (twoFactorGenerationRef.current.generation === generation) {
                failFlow(error, 'two-factor');
            }
            throw error;
        } finally {
            if (twoFactorGenerationRef.current.generation === generation) {
                busyRef.current = false;
                setBusy(false);
            }
        }
    }, [client, inviteToken]);

    const submitTwoFactorCode = useCallback(
        async (otp: string, method?: OnboardingTwoFactorMethod) => {
            if (inviteTokenRef.current !== inviteToken || stateRef.current.phase !== 'two-factor' || busyRef.current) {
                return;
            }
            const { generation } = twoFactorGenerationRef.current;
            busyRef.current = true;
            setBusy(true);
            setSubmitError(null);
            try {
                if (method) {
                    await client.activateTwoFactor(inviteToken, otp, method);
                } else {
                    await client.activateTwoFactor(inviteToken, otp);
                }
                if (twoFactorGenerationRef.current.generation !== generation) return;
                setState({ phase: 'done' });
            } catch (error) {
                if (twoFactorGenerationRef.current.generation !== generation) return;
                if (error instanceof TwoFactorCodeInvalidError) {
                    setSubmitError('two-factor-code');
                } else {
                    failFlow(error, 'two-factor');
                }
            } finally {
                if (twoFactorGenerationRef.current.generation === generation) {
                    busyRef.current = false;
                    setBusy(false);
                }
            }
        },
        [client, inviteToken],
    );

    return {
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
        updatePicture,
        updateAvatar,
        updateAgency,
        setTopics,
        toggleTopic,
        setAlsoCounsellor,
        submitRegistration,
        submitAccountSetup,
        sendTwoFactorEmail,
        submitTwoFactorCode,
    };
};
