import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import AutoDeleteOutlinedIcon from '@mui/icons-material/AutoDeleteOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import CommentsDisabledOutlinedIcon from '@mui/icons-material/CommentsDisabledOutlined';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import GppGoodOutlinedIcon from '@mui/icons-material/GppGoodOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import GroupWorkOutlinedIcon from '@mui/icons-material/GroupWorkOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import MailOutlineOutlinedIcon from '@mui/icons-material/MailOutlineOutlined';
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import PersonRemoveOutlinedIcon from '@mui/icons-material/PersonRemoveOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { TFunction } from 'i18next';
import { useDeletionSettings, type UnavailableReason } from '../../../hooks/useDeletionSettings.hook';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import {
    DELETION_SETTING_KEYS,
    STAFF_CIRCLES_KEY,
    STAFF_CIRCLE_RULES,
    type DeletionAppliesTo,
    type DeletionPreset,
    type DeletionSettingKey,
} from '../../../types/DeletionSettings';
import type { SessionPolicyChange } from '../../../types/SessionPolicySettings';
import { TEMPORARY_ACCOUNT_LIMITS } from '../../../types/TemporaryAccountSettings';
import { toIntlLocale } from '../../../utils/language';
import { CardEditable } from '../../CardEditable';
import { HintText } from '../../HintText';
import { M3Button } from '../../M3Button';
import { Modal } from '../../Modal';
import { MuiNumberFormField, useMuiFieldValue } from '../../mui/MuiFormField';
import { MuiSelectField } from '../../mui/MuiSelectField';
import { MuiSwitchField } from '../../mui/MuiSwitchField';
import { Notify } from '../../Notify';
import { snackbar } from '../../Snackbar';
import { TileSections } from '../../TileSections';
import {
    ACCOUNT_INACTIVITY_FIELDS,
    APPLIES_TO,
    DURATION_UNITS,
    SESSION_GROUPS,
    SIGN_OUT_MAX_MINUTES,
    SIGN_OUT_STEP_MINUTES,
    STAY_SIGNED_IN_LIMIT_DAYS,
    TEMPORARY_ACCOUNT_FIELDS,
    configurationLogKey,
    deletionSettingOf,
    detectProfile,
    durationUnitOf,
    firstOutOfRange,
    hasAmount,
    isAllowed,
    isEmptyPlan,
    newlyImmediate,
    planSave,
    presetTarget,
    rangeOf,
    sessionGroupsOf,
    splitPeriod,
    staffCircleRuleOf,
    staffCirclesSettingOf,
    toPeriod,
    valuesOf,
    type DeletionCardData,
    type DeletionCardValues,
    type DeletionPeriod,
    type DeletionSavePlan,
    type SessionGroup,
} from './deletionSettingsModel';
import { CONFIGURATION_LOG_PATH } from './configurationLogPath';
import { deletionHelp } from './help';
import { SessionPolicyHistory } from './SessionPolicyHistory';
import styles from './styles.module.scss';

const PREFIX = 'globalSettings.deletion';
/** The panels explain rules in whole sentences, so at most two share a row. */
const MAX_COLUMNS = 2;
/** The stores the card shows next to the deletion settings, each with its own endpoint. */
const OLDER_STORES = ['accountInactivity', 'temporaryAccounts', 'sessionPolicy'] as const;

/* ------------------------------------------------------------------ form values */

type FormValues = Record<string, number | boolean | string | undefined>;

const fieldId = (key: DeletionSettingKey) => key.replace(/\./g, '_');
const amountName = (key: DeletionSettingKey) => `${fieldId(key)}_amount`;
const unitName = (key: DeletionSettingKey) => `${fieldId(key)}_unit`;
const STAFF_CIRCLES_FIELD = STAFF_CIRCLES_KEY.replace(/\./g, '_');
const inactivityName = (field: string) => `accountInactivity_${field}`;
const temporaryName = (field: string) => `temporaryAccounts_${field}`;
const sessionName = (group: SessionGroup, field: string) => `sessionPolicy_${group}_${field}`;

const toFormValues = (values: DeletionCardValues) => {
    const form: FormValues = {};
    ACCOUNT_INACTIVITY_FIELDS.forEach((field) => {
        form[inactivityName(field)] = values.accountInactivity?.[field];
    });
    TEMPORARY_ACCOUNT_FIELDS.forEach((field) => {
        form[temporaryName(field)] = values.temporaryAccounts?.[field];
    });
    DELETION_SETTING_KEYS.forEach((key) => {
        const period = values.deletion?.[key];
        if (period === undefined) return;
        const { amount, unit } = splitPeriod(period);
        form[amountName(key)] = amount;
        form[unitName(key)] = unit;
    });
    if (values.staffCircles) form[STAFF_CIRCLES_FIELD] = values.staffCircles;
    SESSION_GROUPS.forEach((group) => {
        const policy = values.sessionPolicy?.[group];
        if (!policy) return;
        form[sessionName(group, 'inactivityMinutes')] = policy.inactivityMinutes;
        form[sessionName(group, 'staySignedInEnabled')] = policy.staySignedInEnabled;
        form[sessionName(group, 'staySignedInMaxDays')] = policy.staySignedInMaxDays;
    });
    return form;
};

/** A number field's value; an emptied field counts as 0 and fails the range check of its field. */
const num = (value: FormValues[string]) => Number(value ?? 0);

/** The values the form shows, for the stores of `base` that are loaded. */
const fromFormValues = (form: FormValues, base: DeletionCardValues): DeletionCardValues => ({
    accountInactivity: base.accountInactivity && {
        askerMonths: num(form[inactivityName('askerMonths')]),
        consultantMonths: num(form[inactivityName('consultantMonths')]),
        otherMonths: num(form[inactivityName('otherMonths')]),
    },
    temporaryAccounts: base.temporaryAccounts && {
        callDeleteAfterMinutes: num(form[temporaryName('callDeleteAfterMinutes')]),
        callMaxLifetimeHours: num(form[temporaryName('callMaxLifetimeHours')]),
        chatInactivityDays: num(form[temporaryName('chatInactivityDays')]),
    },
    deletion:
        base.deletion &&
        Object.fromEntries(
            DELETION_SETTING_KEYS.flatMap((key) =>
                base.deletion?.[key] === undefined
                    ? []
                    : [[key, toPeriod(num(form[amountName(key)]), durationUnitOf(form[unitName(key)]))]],
            ),
        ),
    staffCircles: base.staffCircles ? staffCircleRuleOf(form[STAFF_CIRCLES_FIELD]) ?? base.staffCircles : undefined,
    sessionPolicy:
        base.sessionPolicy &&
        Object.fromEntries(
            SESSION_GROUPS.flatMap((group) => {
                const stored = base.sessionPolicy?.[group];
                if (!stored) return [];
                const staySignedInEnabled = form[sessionName(group, 'staySignedInEnabled')] === true;
                return [
                    [
                        group,
                        {
                            inactivityMinutes: num(form[sessionName(group, 'inactivityMinutes')]),
                            staySignedInEnabled,
                            // The field is hidden while the option is off; a value typed before keeps out of the save.
                            staySignedInMaxDays: staySignedInEnabled
                                ? num(form[sessionName(group, 'staySignedInMaxDays')])
                                : stored.staySignedInMaxDays,
                        },
                    ],
                ];
            }),
        ),
});

/**
 * The fields of a draft that follow a new base: where the draft still holds what the old base had,
 * the user did not touch the field, so it takes the newly confirmed value. A duration's amount and
 * unit count as one field. What the user changed stays as typed.
 */
export const rebaseDraft = (draft: FormValues, oldBase: FormValues, newBase: FormValues): FormValues => {
    const durationFields = new Set(DELETION_SETTING_KEYS.flatMap((key) => [amountName(key), unitName(key)]));
    const groups = [
        ...DELETION_SETTING_KEYS.map((key) => [amountName(key), unitName(key)]),
        ...Object.keys(newBase)
            .filter((name) => !durationFields.has(name))
            .map((name) => [name]),
    ];
    return Object.fromEntries(
        groups.flatMap((names) =>
            names.every((name) => draft[name] === oldBase[name]) ? names.map((name) => [name, newBase[name]]) : [],
        ),
    );
};

/**
 * The user groups where a rebase turns "stay signed in" off under a maximum the user changed. The
 * field hides while the option is off and the save keeps the stored maximum, so the change would
 * be dropped without notice; the admin decides instead.
 */
export const staySignedInConflicts = (draft: FormValues, oldBase: FormValues, newBase: FormValues) =>
    SESSION_GROUPS.filter((group) => {
        const option = sessionName(group, 'staySignedInEnabled');
        const days = sessionName(group, 'staySignedInMaxDays');
        return (
            draft[option] === oldBase[option] &&
            oldBase[option] === true &&
            newBase[option] === false &&
            draft[days] !== oldBase[days]
        );
    });

/* ------------------------------------------------------------------ small parts */

const formatPeriod = (period: DeletionPeriod, t: TFunction) => {
    const { amount, unit } = splitPeriod(period);
    return t(`${PREFIX}.duration.${unit}`, { count: amount });
};

const formatDate = (dateTime: string, language: string) => {
    const date = new Date(dateTime);
    if (Number.isNaN(date.getTime())) return dateTime;
    return new Intl.DateTimeFormat(toIntlLocale(language), { dateStyle: 'long' }).format(date);
};

/** The heading of the panel that holds a deletion value. */
const areaTitleKey = (key: DeletionSettingKey) => {
    if (key === 'deletion.deletedAdviceSeekerNotice') return `${PREFIX}.notice.title`;
    if (key === 'deletion.caseHandover.retention') return `${PREFIX}.caseHandover.title`;
    if (key === 'deletion.adviceSeekerAccount.readWindow') return `${PREFIX}.accountDeletion.title`;
    return `${PREFIX}.chat.${key.split('.')[2]}.title`;
};

/** Where the configuration log shows the history of one value; undefined while that tab does not exist. */
export const configurationLogHref = (settingKey: string, logPath = CONFIGURATION_LOG_PATH) =>
    // The log tab reads the UserService, which holds only the `deletion.*` keys.
    logPath && settingKey.startsWith('deletion.')
        ? `${logPath}?settingKey=${encodeURIComponent(settingKey)}`
        : undefined;

/**
 * ADR-049 D2 under each value: since when it applies and whom a change affects. It links to the
 * value's history in the configuration log once that tab exists. `since`: a date, null for the
 * default, undefined when the store does not report it (then no date is shown).
 */
const Validity = ({
    settingKey,
    since,
    appliesTo,
    inEffect = true,
}: {
    settingKey: string;
    since?: string | null;
    /** A value nothing uses yet: whom a change would affect is left out, it would contradict the notice above. */
    inEffect?: boolean;
    appliesTo: DeletionAppliesTo | 'NEW_ACCOUNTS' | 'NEW_ACCOUNT_DELETIONS' | 'NEW_STAFF_DELETIONS';
}) => {
    const { t, i18n } = useTranslation();
    let start: string | undefined;
    if (since === null) start = t(`${PREFIX}.validity.default`);
    else if (since) start = t(`${PREFIX}.validity.since`, { date: formatDate(since, i18n.language) });
    // The older stores report no date, and no log holds one, so only the reach of a change is named.
    const reach = inEffect ? t(`${PREFIX}.validity.${appliesTo}`) : undefined;
    const text = [start, reach].filter(Boolean).join(' · ');
    if (!text) return null;
    const href = configurationLogHref(settingKey);
    if (!href) {
        return (
            <span className={styles.validityText} data-testid={`validity-${settingKey}`}>
                {text}
            </span>
        );
    }
    return (
        <Link className={styles.validity} to={href} data-testid={`validity-${settingKey}`}>
            {text}
        </Link>
    );
};

const Unavailable = ({ reason }: { reason: Exclude<UnavailableReason, undefined> }) => {
    const { t } = useTranslation();
    return <HintText>{t(`${PREFIX}.unavailable.${reason}`)}</HintText>;
};

/**
 * A setting's name above its field. The panels are narrow and the names long, so a floating label
 * inside the field would be cut off; here it wraps.
 */
const FieldLabel = ({ field, children }: { field: string; children: ReactNode }) => (
    <label className={styles.fieldLabel} htmlFor={field}>
        {children}
    </label>
);

/**
 * A period of the deletion settings: amount and unit, checked against the range the server sends.
 * "Immediately" and "off" stand in the unit list and need no amount; each is offered only where the
 * server allows it.
 */
const DurationField = ({ settingKey, data }: { settingKey: DeletionSettingKey; data: DeletionCardData }) => {
    const { t } = useTranslation();
    const unit = durationUnitOf(useMuiFieldValue<string>(unitName(settingKey)));
    const setting = deletionSettingOf(data.deletion, settingKey);
    if (!setting) return null;
    const { min, max } = rangeOf(setting);
    const rangeMessage = t(`${PREFIX}.validation.range`, { min: formatPeriod(min, t), max: formatPeriod(max, t) });
    const units = DURATION_UNITS.filter(
        (option) => hasAmount(option) || option === unit || isAllowed(setting, toPeriod(0, option)),
    );
    return (
        <div className={styles.setting}>
            {/* Without an amount, the unit field alone holds the value. */}
            <FieldLabel field={hasAmount(unit) ? amountName(settingKey) : unitName(settingKey)}>
                {t(`${PREFIX}.key.${settingKey}`)}
            </FieldLabel>
            <div className={styles.duration}>
                {hasAmount(unit) && (
                    <MuiNumberFormField
                        name={amountName(settingKey)}
                        label={`${t(`${PREFIX}.amount.label`)} *`}
                        required
                        min={1}
                        inputProps={{ step: 1 }}
                        dependencies={[unitName(settingKey)]}
                        rules={[
                            ({ getFieldValue }) => ({
                                validator: (_rule, value) => {
                                    if (!Number.isInteger(value) || value < 1)
                                        return Promise.reject(new Error(t(`${PREFIX}.validation.whole`)));
                                    const period = toPeriod(value, durationUnitOf(getFieldValue(unitName(settingKey))));
                                    return isAllowed(setting, period)
                                        ? Promise.resolve()
                                        : Promise.reject(new Error(rangeMessage));
                                },
                            }),
                        ]}
                    />
                )}
                <MuiSelectField
                    name={unitName(settingKey)}
                    label={`${PREFIX}.unit.label`}
                    required
                    options={units.map((option) => ({ value: option, label: t(`${PREFIX}.unit.${option}`) }))}
                />
            </div>
            {!setting.inEffect && <span className={styles.notInEffect}>{t(`${PREFIX}.notInEffect`)}</span>}
            <Validity
                settingKey={setting.key}
                since={setting.validSince}
                inEffect={setting.inEffect}
                // UserService reports NEW_ADVICE_SEEKERS here too, but the window is taken when a
                // deletion starts, so it also reaches people who already have an account.
                appliesTo={
                    setting.key === 'deletion.adviceSeekerAccount.readWindow'
                        ? 'NEW_ACCOUNT_DELETIONS'
                        : setting.appliesTo
                }
            />
        </div>
    );
};

/**
 * ORISO-Frontend#2974: what happens to the circles a counsellor leads when the account is deleted.
 * A choice, not a period, so it has no amount and no range.
 */
const StaffCirclesField = ({ data }: { data: DeletionCardData }) => {
    const { t } = useTranslation();
    const rule = staffCircleRuleOf(useMuiFieldValue<string>(STAFF_CIRCLES_FIELD));
    const setting = staffCirclesSettingOf(data.deletion);
    if (!setting) return null;
    const rules = STAFF_CIRCLE_RULES.filter((option) => setting.allowedValues?.includes(option) ?? true);
    return (
        <div className={styles.setting}>
            <FieldLabel field={STAFF_CIRCLES_FIELD}>{t(`${PREFIX}.key.${STAFF_CIRCLES_KEY}`)}</FieldLabel>
            <MuiSelectField
                name={STAFF_CIRCLES_FIELD}
                required
                options={rules.map((option) => ({ value: option, label: t(`${PREFIX}.staffCircles.${option}.label`) }))}
            />
            {rule && <HintText>{t(`${PREFIX}.staffCircles.${rule}.effect`)}</HintText>}
            <Validity settingKey={setting.key} since={setting.validSince} appliesTo="NEW_STAFF_DELETIONS" />
        </div>
    );
};

const WholeNumberField = ({
    name,
    label,
    min = 1,
    max,
}: {
    name: string;
    label: string;
    min?: number;
    max: number;
}) => {
    const { t } = useTranslation();
    return (
        <>
            <FieldLabel field={name}>{label}</FieldLabel>
            <MuiNumberFormField
                name={name}
                required
                min={min}
                inputProps={{ step: 1, max }}
                rules={[
                    {
                        required: true,
                        type: 'integer',
                        min,
                        max,
                        message: t(`${PREFIX}.validation.range`, { min, max }),
                    },
                ]}
            />
        </>
    );
};

const SessionGroupFields = ({
    group,
    conflict = false,
    onDiscard,
}: {
    group: SessionGroup;
    /** Another admin turned the option off while this draft changed the maximum. */
    conflict?: boolean;
    onDiscard?: () => void;
}) => {
    const { t } = useTranslation();
    const staySignedIn = useMuiFieldValue<boolean>(sessionName(group, 'staySignedInEnabled'));
    const maxDays = STAY_SIGNED_IN_LIMIT_DAYS[group];
    return (
        <div className={styles.setting}>
            <FieldLabel field={sessionName(group, 'inactivityMinutes')}>
                {t(`${PREFIX}.signIn.inactivityMinutes`)}
            </FieldLabel>
            <MuiNumberFormField
                name={sessionName(group, 'inactivityMinutes')}
                required
                min={SIGN_OUT_STEP_MINUTES}
                inputProps={{ step: SIGN_OUT_STEP_MINUTES, max: SIGN_OUT_MAX_MINUTES }}
                rules={[
                    {
                        validator: (_rule, value) =>
                            Number.isInteger(value) &&
                            value >= SIGN_OUT_STEP_MINUTES &&
                            value <= SIGN_OUT_MAX_MINUTES &&
                            value % SIGN_OUT_STEP_MINUTES === 0
                                ? Promise.resolve()
                                : Promise.reject(
                                      new Error(
                                          t(`${PREFIX}.validation.signOut`, {
                                              step: SIGN_OUT_STEP_MINUTES,
                                              max: SIGN_OUT_MAX_MINUTES,
                                          }),
                                      ),
                                  ),
                    },
                ]}
            />
            <MuiSwitchField
                name={sessionName(group, 'staySignedInEnabled')}
                label={t(`${PREFIX}.signIn.staySignedIn`)}
            />
            {conflict && !staySignedIn && (
                <HintText
                    title={t(`${PREFIX}.signIn.switchConflict.title`)}
                    actions={[{ label: t(`${PREFIX}.signIn.switchConflict.discard`), onClick: () => onDiscard?.() }]}
                >
                    {t(`${PREFIX}.signIn.switchConflict.description`)}
                </HintText>
            )}
            {/* The days only mean something while the option is offered; the stored value stays. */}
            {staySignedIn && (
                <>
                    <FieldLabel field={sessionName(group, 'staySignedInMaxDays')}>
                        {t(`${PREFIX}.signIn.maxDays`)}
                    </FieldLabel>
                    <MuiNumberFormField
                        name={sessionName(group, 'staySignedInMaxDays')}
                        required
                        min={1}
                        inputProps={{ step: 1, max: maxDays }}
                        rules={[
                            {
                                required: true,
                                type: 'integer',
                                min: 1,
                                max: maxDays,
                                message: t(`${PREFIX}.validation.maxDays`, { max: maxDays }),
                            },
                        ]}
                    />
                </>
            )}
            {/* No app signs anyone out by these rules yet (ORISO-Frontend#2469). */}
            <span className={styles.notInEffect}>{t(`${PREFIX}.notInEffect`)}</span>
        </div>
    );
};

/** One area of ADR-049 D8 (Konten, Chats nach Art, Archiv, Anmeldung): a heading, one sentence, its panels. */
const Area = ({ id, children, before }: { id: string; children: ReactNode; before?: ReactNode }) => {
    const { t } = useTranslation();
    const headingId = `deletion-area-${id}`;
    return (
        <section className={styles.area} aria-labelledby={headingId}>
            <h3 id={headingId} className={styles.areaTitle}>
                {t(`${PREFIX}.section.${id}.title`)}
            </h3>
            <p className={styles.areaNote}>{t(`${PREFIX}.section.${id}.note`)}</p>
            {before}
            <TileSections maxColumns={MAX_COLUMNS}>{children}</TileSections>
        </section>
    );
};

const CHAT_PANELS: { id: string; icon: ReactNode; keys: DeletionSettingKey[] }[] = [
    {
        id: 'MAIL',
        icon: <MailOutlineOutlinedIcon />,
        keys: ['deletion.chatType.MAIL.readWindow', 'deletion.chatType.MAIL.retention'],
    },
    {
        id: 'LIVE_CHAT',
        icon: <ForumOutlinedIcon />,
        keys: ['deletion.chatType.LIVE_CHAT.endAfter', 'deletion.chatType.LIVE_CHAT.retention'],
    },
    {
        id: 'GROUP_CHAT',
        icon: <GroupsOutlinedIcon />,
        keys: ['deletion.chatType.GROUP_CHAT.retention', 'deletion.chatType.GROUP_CHAT.readWindow'],
    },
    {
        id: 'INTERNAL_GROUP_CHAT',
        icon: <GroupWorkOutlinedIcon />,
        keys: ['deletion.chatType.INTERNAL_GROUP_CHAT.retention'],
    },
];

const INACTIVITY_ICONS: Record<(typeof ACCOUNT_INACTIVITY_FIELDS)[number], ReactNode> = {
    askerMonths: <PersonOutlineOutlinedIcon />,
    consultantMonths: <SupportAgentOutlinedIcon />,
    otherMonths: <BadgeOutlinedIcon />,
};
const SESSION_ICONS: Record<SessionGroup, ReactNode> = {
    asker: <PersonOutlineOutlinedIcon />,
    consultant: <SupportAgentOutlinedIcon />,
    admin: <AdminPanelSettingsOutlinedIcon />,
};

/** In place of the deletion values when they could not be loaded. */
const DeletionUnavailable = ({ id }: { id: string }) => {
    const { t } = useTranslation();
    return (
        <TileSections.Section wide id={id} title={t(`${PREFIX}.unavailable.deletionTitle`)}>
            <Unavailable reason="failed" />
        </TileSections.Section>
    );
};

/* ------------------------------------------------------------------ preset bar */

const PresetBar = ({
    profile,
    readOnly,
    disabled,
    incomplete,
    onApply,
}: {
    profile?: ReturnType<typeof detectProfile>;
    readOnly: boolean;
    disabled: boolean;
    /** A store the admin may see did not load: a preset would leave its values as they are. */
    incomplete: boolean;
    onApply: (preset: DeletionPreset) => void;
}) => {
    const { t } = useTranslation();
    return (
        <TileSections.Section
            wide
            id="deletion-presets"
            title={t(`${PREFIX}.preset.title`)}
            note={t(`${PREFIX}.preset.note`)}
        >
            {profile && (
                <p className={styles.profile} data-testid="deletion-profile" aria-live="polite">
                    {t(`${PREFIX}.preset.status`, { profile: t(`${PREFIX}.preset.${profile}`) })}
                </p>
            )}
            {!readOnly && incomplete && <HintText>{t(`${PREFIX}.preset.incomplete`)}</HintText>}
            {!readOnly && (
                <div className={styles.presetActions}>
                    {(['KDG_DEFAULTS', 'DSGVO_DEFAULTS'] as const).map((preset) => (
                        <M3Button key={preset} variant="tonal" disabled={disabled} onClick={() => onApply(preset)}>
                            {t(`${PREFIX}.preset.apply`, { profile: t(`${PREFIX}.preset.${preset}`) })}
                        </M3Button>
                    ))}
                </div>
            )}
        </TileSections.Section>
    );
};

/* ------------------------------------------------------------------ card */

/**
 * Keeps the form on the confirmed values while the card is not being edited. A draft is saved
 * against the values it was opened on, not against newer ones a refetch brought in meanwhile.
 * While the card is edited, `onRebase` may still move that base (after a failed save).
 * `submitted` holds the data a save was sent with: the card closes before `isSaving` arrives, and
 * syncing then would replace the draft that a failure has to bring back. A later snapshot differs
 * from it, so a successful save still syncs.
 */
const SyncForm = ({
    signature,
    editing,
    submitted,
    onSync,
    onRebase,
    onClosed,
    onEditingChange,
}: {
    signature: string;
    editing: boolean;
    submitted: { readonly current: string | undefined };
    onSync: () => void;
    onRebase: () => void;
    onClosed: () => void;
    onEditingChange: (editing: boolean) => void;
}) => {
    const shown = useRef<string | undefined>(undefined);
    useEffect(() => onEditingChange(editing), [editing, onEditingChange]);
    const wasEditing = useRef(editing);
    useEffect(() => {
        if (wasEditing.current && !editing) onClosed();
        wasEditing.current = editing;
    });
    useEffect(() => {
        if (editing) {
            onRebase();
            return;
        }
        if (shown.current === signature || submitted.current === signature) return;
        shown.current = signature;
        onSync();
    }, [editing, signature, submitted, onSync, onRebase]);
    return null;
};

export interface DeletionSettingsCardProps {
    data: DeletionCardData;
    isLoading: boolean;
    isSaving: boolean;
    /** The deletion settings could not be loaded. */
    error?: unknown;
    /** Older stores that could not be loaded; their values are left out. */
    unavailable?: Partial<Record<'accountInactivity' | 'temporaryAccounts' | 'sessionPolicy', UnavailableReason>>;
    /** The audit log of the sign-in rules; only the TenantService keeps it. */
    sessionPolicyHistory?: { changes?: SessionPolicyChange[]; isLoading: boolean; error?: unknown };
    /** ADR-049 D4: Träger and Beratungsstelle admins see the rules but cannot change them. */
    readOnly: boolean;
    onSave: (plan: DeletionSavePlan, options?: { onError?: () => void }) => void;
}

/**
 * ORISO-Admin#1367 (ADR-049 D8): one tile for every deletion period and the sign-in rules, in the
 * pattern of the Funktionszugriff page. Each value names since when it applies and whom a change
 * affects (D2) and links to its history in the configuration log. Two presets set every value at once (D7).
 */
export const DeletionSettingsCard = ({
    data,
    isLoading,
    isSaving,
    error,
    unavailable: reported = {},
    sessionPolicyHistory,
    readOnly,
    onSave,
}: DeletionSettingsCardProps) => {
    const { t } = useTranslation();
    const values = useMemo(() => valuesOf(data), [data]);
    // The platform admin may read every store. A 403 to them means a service that does not serve the
    // route yet (an older TenantService), so the values are missing like after any failed load.
    const unavailable: typeof reported = readOnly
        ? reported
        : Object.fromEntries(OLDER_STORES.map((store) => [store, reported[store] && 'failed']));
    const profile = detectProfile(values);
    const [pendingPreset, setPendingPreset] = useState<DeletionPreset>();
    const [editing, setEditing] = useState(false);
    /** The values the form was last filled from: the base of the draft being edited. */
    const synced = useRef<DeletionCardData>(data);
    /** The same base for rendering: while a draft is open, it decides which stores have fields. */
    const [draftBase, setDraftBase] = useState<DeletionCardData>(data);
    /** Groups whose changed "stay signed in" maximum met another admin's "off" (see staySignedInConflicts). */
    const [switchConflicts, setSwitchConflicts] = useState<SessionGroup[]>([]);
    /** Set when a save fails; the store values read back after it become the draft's base. */
    const rebaseAfterFailure = useRef(false);
    /** The periods a save would set to "immediately", while the admin is asked about them. */
    const [pendingImmediate, setPendingImmediate] = useState<DeletionSettingKey[]>([]);
    const confirmImmediate = useRef<(() => void) | undefined>(undefined);
    /** The keys the admin just agreed to; the save that follows does not ask about them again. */
    const agreedImmediate = useRef<DeletionSettingKey[]>([]);
    const closeImmediate = useCallback(() => {
        confirmImmediate.current = undefined;
        setPendingImmediate([]);
    }, []);
    /** See SyncForm: set from sending a save until the card is open again. */
    const submitted = useRef<string | undefined>(undefined);
    // All of it, revisions and fields of other cards included: the save base must not go stale.
    const signature = JSON.stringify(data);
    // Each area stands on its own store: a failed deletion read leaves the older stores editable.
    const loaded = Boolean(data.deletion || data.accountInactivity || data.temporaryAccounts || data.sessionPolicy);
    // A preset sets every value the admin may see. While one of those stores failed to load, it
    // would stay as it was without notice; a store that is not for this admin (403) is no reason.
    // A failed reload counts too: the last values stay cached, but they may be stale.
    const presetIncomplete =
        !data.deletion ||
        Boolean(error) ||
        OLDER_STORES.some(
            (store) => unavailable[store] === 'failed' || (!data[store] && unavailable[store] !== 'forbidden'),
        );

    // Values this admin may not read could differ, so the visible ones cannot prove a profile.
    // One visible value off both profiles still proves "Individuell".
    const profileUnproven = profile !== 'CUSTOM' && OLDER_STORES.some((store) => unavailable[store] === 'forbidden');

    const applyPreset = useCallback(() => {
        if (!pendingPreset) return;
        const target = presetTarget(values, pendingPreset);
        const profileName = t(`${PREFIX}.preset.${pendingPreset}`);
        setPendingPreset(undefined);
        // Again on confirm: a store can fail while the dialog is open.
        if (presetIncomplete) {
            snackbar.error({ content: t(`${PREFIX}.preset.incomplete`) });
            return;
        }
        // Checked before the first request, so a refused value leaves every store as it was.
        const blocked = firstOutOfRange(data, target);
        if (blocked) {
            snackbar.error({
                content: t(`${PREFIX}.preset.outOfRange`, {
                    profile: profileName,
                    setting: `${t(areaTitleKey(blocked.key))} · ${t(`${PREFIX}.key.${blocked.key}`)}`,
                    min: formatPeriod(rangeOf(blocked).min, t),
                    max: formatPeriod(rangeOf(blocked).max, t),
                }),
            });
            return;
        }
        const plan = planSave(data, target, pendingPreset);
        // As the manual save: nothing to send, nothing to report as saved.
        if (isEmptyPlan(plan)) {
            snackbar.info({ content: t(`${PREFIX}.preset.alreadyApplied`, { profile: profileName }), duration: 3 });
            return;
        }
        onSave(plan);
    }, [data, onSave, pendingPreset, presetIncomplete, t, values]);

    return (
        <>
            <CardEditable
                className={styles.card}
                variant="dialog"
                autoHeight
                headerIcon={<AutoDeleteOutlinedIcon />}
                help={deletionHelp}
                titleKey="globalSettings.deletion.title"
                subTitleKey={`${PREFIX}.description`}
                initialValues={toFormValues(values)}
                isLoading={isLoading || isSaving}
                allowEdit={loaded && !isLoading && !isSaving}
                readOnlyAccess={readOnly}
                readOnlyHint={t(`${PREFIX}.readOnlyTooltip`)}
                editButtonPlacement="footer"
                onSave={(_submitted, options) => {
                    // Used up by this save, whatever comes of it: a blocked one must not leave it behind.
                    const agreed = agreedImmediate.current;
                    agreedImmediate.current = [];
                    // All the form holds, also the fields of areas that are folded away.
                    const formValues: FormValues = options?.form?.getFieldsValue(true) ?? {};
                    const base = synced.current;
                    const baseValues = valuesOf(base);
                    // The admin has to decide first: turn the option on again or discard the maximum.
                    const undecided = switchConflicts.some(
                        (group) =>
                            formValues[sessionName(group, 'staySignedInEnabled')] !== true &&
                            num(formValues[sessionName(group, 'staySignedInMaxDays')]) !==
                                baseValues.sessionPolicy?.[group]?.staySignedInMaxDays,
                    );
                    if (undecided) {
                        snackbar.error({ content: t(`${PREFIX}.signIn.switchConflict.blocked`) });
                        options?.onError?.();
                        return;
                    }
                    const target = fromFormValues({ ...toFormValues(baseValues), ...formValues }, baseValues);
                    const plan = planSave(base, target, null);
                    if (isEmptyPlan(plan)) return;
                    // "Immediately" deletes for good within a minute, so the admin confirms it first.
                    // The draft stays open meanwhile; confirming submits it again.
                    const immediate = newlyImmediate(plan);
                    if (immediate.some((key) => !agreed.includes(key))) {
                        confirmImmediate.current = () => {
                            agreedImmediate.current = immediate;
                            options?.form?.submit();
                        };
                        setPendingImmediate(immediate);
                        options?.onError?.();
                        return;
                    }
                    submitted.current = signature;
                    onSave(plan, {
                        onError: () => {
                            rebaseAfterFailure.current = true;
                            options?.onError?.();
                        },
                    });
                }}
            >
                {({ editing: isEditing, form }) => {
                    // An open draft shows the stores of its base only: a store that loads meanwhile
                    // would look editable, but the save leaves out what the base does not have.
                    const shown = isEditing ? draftBase : data;
                    const shownGroups = sessionGroupsOf(shown.sessionPolicy);
                    return (
                        <>
                            <SyncForm
                                signature={signature}
                                editing={isEditing}
                                submitted={submitted}
                                onSync={() => {
                                    rebaseAfterFailure.current = false;
                                    setSwitchConflicts((open) => (open.length ? [] : open));
                                    form.setFieldsValue(toFormValues(values));
                                    synced.current = data;
                                    setDraftBase(data);
                                }}
                                onRebase={() => {
                                    // Open again, so no save is on its way any more.
                                    submitted.current = undefined;
                                    // The card reopened with the draft after a failed save. What part of it
                                    // was saved is now confirmed: a retry sends only the rest.
                                    if (!rebaseAfterFailure.current) return;
                                    // A readback can bring some stores and fail for others, which keep
                                    // their cached values. So follow every newer snapshot while this draft
                                    // is open: a retry carries the newest revision (the older stores) or
                                    // the newest values (the deletion store, whose changes carry the value
                                    // they expect).
                                    if (signature === JSON.stringify(synced.current)) return;
                                    const draft: FormValues = form.getFieldsValue(true);
                                    const oldBase = toFormValues(valuesOf(synced.current));
                                    const newBase = toFormValues(values);
                                    const conflicts = staySignedInConflicts(draft, oldBase, newBase);
                                    // An undecided conflict stays when a later snapshot arrives.
                                    setSwitchConflicts((open) => [...new Set([...open, ...conflicts])]);
                                    // Fields the user left alone take what another admin may have saved meanwhile.
                                    form.setFieldsValue(rebaseDraft(draft, oldBase, newBase));
                                    synced.current = data;
                                    setDraftBase(data);
                                }}
                                // Saved or cancelled: the next draft keeps its base until its own save fails.
                                onClosed={() => {
                                    rebaseAfterFailure.current = false;
                                    // Also when validation refused the agreed save, so `onSave` never ran.
                                    agreedImmediate.current = [];
                                }}
                                onEditingChange={setEditing}
                            />
                            {readOnly && <HintText className={styles.readOnly}>{t(`${PREFIX}.readOnlyHint`)}</HintText>}
                            {Boolean(error) && (
                                <Notify
                                    retry
                                    quietText={t('notify.tile.notLoaded')}
                                    causeKey="globalSettings:load"
                                    title={t('notify.title.globalSettings')}
                                    severity="error"
                                >
                                    {t(`${PREFIX}.error.load`)}
                                </Notify>
                            )}
                            {loaded && (
                                <div className={styles.body}>
                                    <TileSections>
                                        <PresetBar
                                            // With a store missing, the card cannot tell which profile is in place.
                                            profile={presetIncomplete || profileUnproven ? undefined : profile}
                                            readOnly={readOnly}
                                            disabled={presetIncomplete || isEditing || isSaving || isLoading}
                                            incomplete={presetIncomplete}
                                            onApply={setPendingPreset}
                                        />
                                    </TileSections>

                                    <Area id="accounts">
                                        {ACCOUNT_INACTIVITY_FIELDS.map((field) => (
                                            <TileSections.Section
                                                key={field}
                                                id={`deletion-inactive-${field}`}
                                                icon={INACTIVITY_ICONS[field]}
                                                title={t(`${PREFIX}.inactive.${field}.title`)}
                                                note={t(`${PREFIX}.inactive.${field}.description`)}
                                            >
                                                {shown.accountInactivity ? (
                                                    <div className={styles.setting}>
                                                        <WholeNumberField
                                                            name={inactivityName(field)}
                                                            label={t(`${PREFIX}.inactive.field`)}
                                                            max={2147483647}
                                                        />
                                                        <Validity
                                                            settingKey={configurationLogKey.accountInactivity(field)}
                                                            appliesTo={APPLIES_TO.accountInactivity[field]}
                                                        />
                                                    </div>
                                                ) : (
                                                    <Unavailable reason={unavailable.accountInactivity ?? 'failed'} />
                                                )}
                                            </TileSections.Section>
                                        ))}
                                        {/* Missing from a UserService that does not know the setting yet. */}
                                        {deletionSettingOf(
                                            shown.deletion,
                                            'deletion.adviceSeekerAccount.readWindow',
                                        ) && (
                                            <TileSections.Section
                                                id="deletion-advice-seeker-account"
                                                icon={<PersonRemoveOutlinedIcon />}
                                                title={t(`${PREFIX}.accountDeletion.title`)}
                                                note={t(`${PREFIX}.accountDeletion.description`)}
                                            >
                                                <DurationField
                                                    settingKey="deletion.adviceSeekerAccount.readWindow"
                                                    data={shown}
                                                />
                                            </TileSections.Section>
                                        )}
                                        {staffCirclesSettingOf(shown.deletion) && (
                                            <TileSections.Section
                                                id="deletion-staff-account"
                                                icon={<PersonOffOutlinedIcon />}
                                                title={t(`${PREFIX}.staffAccountDeletion.title`)}
                                                note={t(`${PREFIX}.staffAccountDeletion.description`)}
                                            >
                                                <StaffCirclesField data={shown} />
                                            </TileSections.Section>
                                        )}
                                        <TileSections.Section
                                            id="deletion-never-wrote"
                                            icon={<HowToRegOutlinedIcon />}
                                            title={t(`${PREFIX}.neverWrote.title`)}
                                            note={t(`${PREFIX}.neverWrote.description`)}
                                        >
                                            <HintText>{t(`${PREFIX}.neverWrote.notYet`)}</HintText>
                                        </TileSections.Section>
                                        <TileSections.Section
                                            id="deletion-temporary"
                                            icon={<GppGoodOutlinedIcon />}
                                            title={t(`${PREFIX}.temporary.title`)}
                                            note={t(`${PREFIX}.temporary.description`)}
                                        >
                                            {shown.temporaryAccounts ? (
                                                <div className={styles.setting}>
                                                    {TEMPORARY_ACCOUNT_FIELDS.map((field) => (
                                                        <div key={field} className={styles.setting}>
                                                            <WholeNumberField
                                                                name={temporaryName(field)}
                                                                label={t(`${PREFIX}.temporary.${field}`)}
                                                                max={TEMPORARY_ACCOUNT_LIMITS[field].max}
                                                            />
                                                            <Validity
                                                                settingKey={configurationLogKey.temporaryAccounts(
                                                                    field,
                                                                )}
                                                                appliesTo={APPLIES_TO.temporaryAccounts}
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <Unavailable reason={unavailable.temporaryAccounts ?? 'failed'} />
                                            )}
                                        </TileSections.Section>
                                    </Area>

                                    <Area id="chats">
                                        {!shown.deletion && <DeletionUnavailable id="deletion-chat-unavailable" />}
                                        {Boolean(shown.deletion) &&
                                            CHAT_PANELS.map((panel) => (
                                                <TileSections.Section
                                                    key={panel.id}
                                                    id={`deletion-chat-${panel.id}`}
                                                    icon={panel.icon}
                                                    title={t(`${PREFIX}.chat.${panel.id}.title`)}
                                                    note={t(`${PREFIX}.chat.${panel.id}.description`)}
                                                >
                                                    {panel.keys.map((key) => (
                                                        <DurationField key={key} settingKey={key} data={shown} />
                                                    ))}
                                                </TileSections.Section>
                                            ))}
                                    </Area>

                                    <Area
                                        id="archive"
                                        before={
                                            <div className={styles.hints}>
                                                <HintText title={t(`${PREFIX}.archive.restore.title`)}>
                                                    {t(`${PREFIX}.archive.restore.description`)}
                                                </HintText>
                                            </div>
                                        }
                                    >
                                        {shown.deletion ? (
                                            <TileSections.Section
                                                id="deletion-notice"
                                                icon={<CommentsDisabledOutlinedIcon />}
                                                title={t(`${PREFIX}.notice.title`)}
                                                note={t(`${PREFIX}.notice.description`)}
                                            >
                                                <DurationField
                                                    settingKey="deletion.deletedAdviceSeekerNotice"
                                                    data={shown}
                                                />
                                            </TileSections.Section>
                                        ) : (
                                            <DeletionUnavailable id="deletion-notice-unavailable" />
                                        )}
                                        {/* Missing from a UserService that does not know the setting yet. */}
                                        {deletionSettingOf(shown.deletion, 'deletion.caseHandover.retention') && (
                                            <TileSections.Section
                                                id="deletion-case-handover"
                                                icon={<AssignmentTurnedInOutlinedIcon />}
                                                title={t(`${PREFIX}.caseHandover.title`)}
                                                note={t(`${PREFIX}.caseHandover.description`)}
                                            >
                                                <DurationField
                                                    settingKey="deletion.caseHandover.retention"
                                                    data={shown}
                                                />
                                            </TileSections.Section>
                                        )}
                                    </Area>

                                    <Area id="signIn">
                                        {shown.sessionPolicy ? (
                                            shownGroups.map((group) => (
                                                <TileSections.Section
                                                    key={group}
                                                    id={`deletion-sign-in-${group}`}
                                                    icon={SESSION_ICONS[group]}
                                                    title={t(`${PREFIX}.signIn.${group}.title`)}
                                                    note={t(`${PREFIX}.signIn.${group}.description`)}
                                                >
                                                    <SessionGroupFields
                                                        group={group}
                                                        conflict={switchConflicts.includes(group)}
                                                        onDiscard={() => {
                                                            form.setFieldsValue({
                                                                [sessionName(group, 'staySignedInMaxDays')]:
                                                                    synced.current.sessionPolicy?.[group]
                                                                        ?.staySignedInMaxDays,
                                                            });
                                                            setSwitchConflicts((open) =>
                                                                open.filter((other) => other !== group),
                                                            );
                                                        }}
                                                    />
                                                </TileSections.Section>
                                            ))
                                        ) : (
                                            <TileSections.Section
                                                wide
                                                id="deletion-sign-in-unavailable"
                                                title={t(`${PREFIX}.section.signIn.title`)}
                                            >
                                                <Unavailable reason={unavailable.sessionPolicy ?? 'failed'} />
                                            </TileSections.Section>
                                        )}
                                        {shown.sessionPolicy && sessionPolicyHistory && (
                                            <TileSections.Section
                                                wide
                                                id="deletion-sign-in-history"
                                                title={t('globalSettings.sessionPolicy.history.title')}
                                                note={t('globalSettings.sessionPolicy.history.hint')}
                                            >
                                                <SessionPolicyHistory
                                                    history={sessionPolicyHistory.changes}
                                                    isLoading={sessionPolicyHistory.isLoading}
                                                    error={sessionPolicyHistory.error}
                                                />
                                            </TileSections.Section>
                                        )}
                                    </Area>
                                </div>
                            )}
                        </>
                    );
                }}
            </CardEditable>
            {pendingImmediate.length > 0 && (
                <Modal
                    open
                    titleKey={`${PREFIX}.immediate.confirm.title`}
                    okLabelKey={`${PREFIX}.immediate.confirm.ok`}
                    cancelLabelKey={`${PREFIX}.immediate.confirm.cancel`}
                    icon={<AutoDeleteOutlinedIcon fontSize="inherit" />}
                    onConfirm={() => {
                        const confirm = confirmImmediate.current;
                        closeImmediate();
                        confirm?.();
                    }}
                    onClose={closeImmediate}
                >
                    <p className={styles.confirmText}>{t(`${PREFIX}.immediate.confirm.content`)}</p>
                    <ul className={styles.confirmList}>
                        {pendingImmediate.map((key) => (
                            <li key={key}>
                                {`${t(areaTitleKey(key))} · ${t(`${PREFIX}.key.${key}`)}`}
                                {deletionSettingOf(data.deletion, key)?.inEffect === false &&
                                    ` (${t(`${PREFIX}.notInEffect`)})`}
                            </li>
                        ))}
                    </ul>
                </Modal>
            )}
            {pendingPreset && !editing && (
                <Modal
                    open
                    titleKey={`${PREFIX}.preset.confirm.title`}
                    titleKeyOptions={{ profile: t(`${PREFIX}.preset.${pendingPreset}`) }}
                    contentKey={`${PREFIX}.preset.confirm.content`}
                    contentKeyOptions={{ profile: t(`${PREFIX}.preset.${pendingPreset}`) }}
                    okLabelKey={`${PREFIX}.preset.confirm.ok`}
                    cancelLabelKey={`${PREFIX}.preset.confirm.cancel`}
                    icon={<AutoDeleteOutlinedIcon fontSize="inherit" />}
                    onConfirm={applyPreset}
                    onClose={() => setPendingPreset(undefined)}
                />
            )}
        </>
    );
};

/** The card on the global settings page; only the platform admin may change it (ADR-049 D4). */
export const DeletionSettingsCardContainer = () => {
    const { isSuperAdmin } = useUserRoles();
    const settings = useDeletionSettings();
    return (
        <DeletionSettingsCard
            data={settings.data}
            isLoading={settings.isLoading}
            isSaving={settings.isSaving}
            error={settings.error}
            unavailable={settings.unavailable}
            sessionPolicyHistory={settings.sessionPolicyHistory}
            readOnly={!isSuperAdmin}
            onSave={(plan, options) => settings.save(plan, { onError: () => options?.onError?.() })}
        />
    );
};
