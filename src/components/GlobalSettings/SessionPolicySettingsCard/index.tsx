import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
    SESSION_INACTIVITY_MAX_MINUTES,
    SESSION_INACTIVITY_STEP_MINUTES,
    SESSION_USER_TYPES,
    STAY_SIGNED_IN_MAX_DAYS,
    type SessionPolicyChange,
    type SessionPolicySettings,
    type SessionUserType,
} from '../../../types/SessionPolicySettings';
import { FETCH_ERRORS } from '../../../api/fetchData';
import { CardEditable } from '../../CardEditable';
import { DataTable, DataTableCell, DataTableHeader, DataTableRow } from '../../DataTable';
import { M3Button } from '../../M3Button';
import { MuiNumberFormField, useMuiFieldValue } from '../../mui/MuiFormField';
import { MuiSwitchField } from '../../mui/MuiSwitchField';
import { Notify } from '../../Notify';
import { TileSections } from '../../TileSections';
import { useSessionPolicySettings } from '../../../hooks/useSessionPolicySettings.hook';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { toIntlLocale } from '../../../utils/language';
import { toSessionPolicyPeriods, type SessionPolicyPeriod } from './sessionPolicyHistory';
import styles from './styles.module.scss';

interface Props {
    data?: SessionPolicySettings;
    isLoading: boolean;
    isSaving: boolean;
    error?: unknown;
    onSave: (settings: SessionPolicySettings, options?: { onError?: () => void }) => void;
    /** The audit log, one line per change; the card shows it as "applied from … until …". */
    history?: SessionPolicyChange[];
    isHistoryLoading?: boolean;
    historyError?: unknown;
}

/** The form is flat (`askerInactivityMinutes` …), so every field has its own id and label. */
type FormValues = Record<`${SessionUserType}InactivityMinutes` | `${SessionUserType}MaxDays`, number> &
    Record<`${SessionUserType}StaySignedIn`, boolean>;

const toFormValues = (data: SessionPolicySettings) =>
    // SAFETY: the entries are built from SESSION_USER_TYPES, so every FormValues key is set, each
    // with the value type of its field.
    Object.fromEntries(
        SESSION_USER_TYPES.flatMap((userType) => [
            [`${userType}InactivityMinutes`, data[userType].inactivityMinutes],
            [`${userType}StaySignedIn`, data[userType].staySignedInEnabled],
            [`${userType}MaxDays`, data[userType].staySignedInMaxDays],
        ]),
    ) as FormValues;

/** The part of the form `CardEditable` hands to its children that this card needs. */
interface CardForm {
    setFieldsValue: (values: FormValues) => void;
}

/**
 * Keeps the form on the confirmed server values while the card is not being edited, and reports
 * through `onSynced` which server state the form shows. A draft is saved against that state, not against a
 * newer one that a refetch brought in while the draft was open.
 */
const SyncConfirmedSettings = ({
    data,
    editing,
    form,
    onSynced,
}: {
    data?: SessionPolicySettings;
    editing: boolean;
    form: CardForm;
    onSynced: (shown: SessionPolicySettings) => void;
}) => {
    const syncedRevision = useRef<number | undefined>(undefined);
    useEffect(() => {
        if (!data || editing || syncedRevision.current === data.revision) return;
        form.setFieldsValue(toFormValues(data));
        syncedRevision.current = data.revision;
        onSynced(data);
    }, [data, editing, form, onSynced]);
    return null;
};

const UserTypeFields = ({ userType }: { userType: SessionUserType }) => {
    const { t } = useTranslation();
    const staySignedIn = useMuiFieldValue<boolean>(`${userType}StaySignedIn`);
    const maxDays = STAY_SIGNED_IN_MAX_DAYS[userType];
    const inactivityMessage = t('globalSettings.sessionPolicy.validation.inactivity', {
        step: SESSION_INACTIVITY_STEP_MINUTES,
        max: SESSION_INACTIVITY_MAX_MINUTES,
    });
    const maxDaysMessage = t('globalSettings.sessionPolicy.validation.maxDays', { max: maxDays });

    return (
        <div className={styles.fields}>
            <MuiNumberFormField
                name={`${userType}InactivityMinutes`}
                label={t(`globalSettings.sessionPolicy.${userType}.inactivityMinutes`)}
                helpText={t('globalSettings.sessionPolicy.inactivityHelp', { step: SESSION_INACTIVITY_STEP_MINUTES })}
                required
                min={SESSION_INACTIVITY_STEP_MINUTES}
                inputProps={{ step: SESSION_INACTIVITY_STEP_MINUTES, max: SESSION_INACTIVITY_MAX_MINUTES }}
                rules={[
                    {
                        validator: (_rule, value) =>
                            Number.isInteger(value) &&
                            value >= SESSION_INACTIVITY_STEP_MINUTES &&
                            value <= SESSION_INACTIVITY_MAX_MINUTES &&
                            value % SESSION_INACTIVITY_STEP_MINUTES === 0
                                ? Promise.resolve()
                                : Promise.reject(new Error(inactivityMessage)),
                    },
                ]}
            />
            <MuiSwitchField
                name={`${userType}StaySignedIn`}
                label={t(`globalSettings.sessionPolicy.${userType}.staySignedIn`)}
                helpText={t('globalSettings.sessionPolicy.staySignedInHelp')}
            />
            {/* The days only mean something while the option is offered; the stored value stays. */}
            {staySignedIn && (
                <MuiNumberFormField
                    name={`${userType}MaxDays`}
                    label={t(`globalSettings.sessionPolicy.${userType}.maxDays`)}
                    helpText={t('globalSettings.sessionPolicy.maxDaysHelp', { max: maxDays })}
                    required
                    min={1}
                    inputProps={{ step: 1, max: maxDays }}
                    rules={[{ required: true, type: 'integer', min: 1, max: maxDays, message: maxDaysMessage }]}
                />
            )}
        </div>
    );
};

const valueLabel = (period: Pick<SessionPolicyPeriod, 'setting'>, value: string, t: TFunction) =>
    period.setting === 'staySignedInEnabled'
        ? t(`globalSettings.sessionPolicy.value.${value === 'true' ? 'on' : 'off'}`)
        : value;

const formatDateTime = (dateTime: string, language: string) => {
    const date = new Date(dateTime);
    if (Number.isNaN(date.getTime())) return dateTime;
    return new Intl.DateTimeFormat(toIntlLocale(language), { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

/** So the card stays short: the newest lines first, the rest behind one button. */
const HISTORY_PREVIEW_ROWS = 6;

const HistoryTable = ({
    history,
    isLoading,
    error,
}: {
    history?: SessionPolicyChange[];
    isLoading: boolean;
    error?: unknown;
}) => {
    const { t, i18n } = useTranslation();
    const [showAll, setShowAll] = useState(false);
    const periods = useMemo(() => toSessionPolicyPeriods(history ?? []), [history]);
    const visible = showAll ? periods : periods.slice(0, HISTORY_PREVIEW_ROWS);
    const columns = (['setting', 'value', 'from', 'until', 'changedBy'] as const).map((key) => ({
        key,
        label: t(`globalSettings.sessionPolicy.history.column.${key}`),
    }));

    /**
     * Below 768px the rows stack and the column headings are hidden from view, so each value names
     * its column itself. Screen readers still get the headings, hence `aria-hidden`.
     */
    const stackedLabel = (key: 'value' | 'from' | 'until' | 'changedBy') => (
        <span className={styles.stackedLabel} aria-hidden="true">
            {t(`globalSettings.sessionPolicy.history.column.${key}`)}
        </span>
    );

    if (error) {
        return (
            <Notify title={t('notify.title.globalSettings')} severity="error">
                {t('globalSettings.sessionPolicy.history.error')}
            </Notify>
        );
    }

    return (
        <div className={styles.history}>
            <DataTable
                ariaLabel={t('globalSettings.sessionPolicy.history.title')}
                header={<DataTableHeader columns={columns} />}
                loading={isLoading}
                skeletonRows={3}
                skeletonColumns={columns.length}
                isEmpty={!isLoading && periods.length === 0}
                empty={<p className={styles.historyNote}>{t('globalSettings.sessionPolicy.history.empty')}</p>}
                stackedOnMobile
            >
                {visible.map((period) => (
                    <DataTableRow key={`${period.userType}:${period.setting}:${period.effectiveFrom}`}>
                        <DataTableCell>
                            {t(`globalSettings.sessionPolicy.history.setting.${period.userType}.${period.setting}`)}
                        </DataTableCell>
                        <DataTableCell>
                            {stackedLabel('value')}
                            {valueLabel(period, period.newValue, t)}
                        </DataTableCell>
                        <DataTableCell>
                            {stackedLabel('from')}
                            {formatDateTime(period.effectiveFrom, i18n.language)}
                        </DataTableCell>
                        <DataTableCell>
                            {stackedLabel('until')}
                            {period.effectiveUntil
                                ? formatDateTime(period.effectiveUntil, i18n.language)
                                : t('globalSettings.sessionPolicy.history.current')}
                        </DataTableCell>
                        <DataTableCell>
                            {stackedLabel('changedBy')}
                            {period.changedByName ?? t('globalSettings.sessionPolicy.history.system')}
                        </DataTableCell>
                    </DataTableRow>
                ))}
            </DataTable>
            {periods.length > HISTORY_PREVIEW_ROWS && (
                <M3Button variant="text" aria-pressed={showAll} onClick={() => setShowAll((shown) => !shown)}>
                    {t(`globalSettings.sessionPolicy.history.${showAll ? 'showLess' : 'showAll'}`, {
                        count: periods.length,
                    })}
                </M3Button>
            )}
        </div>
    );
};

/**
 * ORISO-Admin#1623 (ORISO-Frontend#1071 decision D4): the platform admin sets, per user type, after
 * how long without input a person is signed out and whether "stay signed in" is offered, and sees
 * which value applied from when to when. Organisation admins never see this card.
 */
export const SessionPolicySettingsCard = ({
    data,
    isLoading,
    isSaving,
    error,
    onSave,
    history,
    isHistoryLoading = false,
    historyError,
}: Props) => {
    const { t } = useTranslation();
    /** The server state the form was last filled from: the base of the draft being edited. */
    const synced = useRef<SessionPolicySettings | undefined>(undefined);
    const rememberSynced = useCallback((shown: SessionPolicySettings) => {
        synced.current = shown;
    }, []);

    return (
        <CardEditable
            className={styles.card}
            variant="dialog"
            headerIcon={<TimerOutlinedIcon />}
            note={{
                icon: <AdminPanelSettingsOutlinedIcon />,
                text: t('globalSettings.sessionPolicy.platformOnlyNotice'),
            }}
            titleKey="globalSettings.sessionPolicy.title"
            subTitleKey="globalSettings.sessionPolicy.description"
            initialValues={data ? toFormValues(data) : undefined}
            isLoading={isLoading || isSaving}
            allowEdit={Boolean(data) && !isLoading && !isSaving && !error}
            editButtonPlacement="footer"
            onSave={(values: Partial<FormValues>, options) => {
                // The draft was opened on `synced`. Sending a newer revision with the draft's older
                // values would pass the server's revision check and overwrite someone else's change.
                const base = synced.current ?? data;
                if (!base) return;
                const confirmed = toFormValues(base);
                const chosen = { ...confirmed, ...values };
                onSave(
                    {
                        // SAFETY: one entry per SESSION_USER_TYPES member, each a complete policy object.
                        ...(Object.fromEntries(
                            SESSION_USER_TYPES.map((userType) => [
                                userType,
                                {
                                    inactivityMinutes: chosen[`${userType}InactivityMinutes`],
                                    staySignedInEnabled: chosen[`${userType}StaySignedIn`] === true,
                                    staySignedInMaxDays: chosen[`${userType}MaxDays`],
                                },
                            ]),
                        ) as Pick<SessionPolicySettings, SessionUserType>),
                        revision: base.revision,
                    },
                    options,
                );
            }}
        >
            {({ editing, form }) => (
                <>
                    <SyncConfirmedSettings data={data} editing={editing} form={form} onSynced={rememberSynced} />
                    {Boolean(error) && (
                        <Notify
                            retry
                            quietText={t('notify.tile.notLoaded')}
                            causeKey="globalSettings:load"
                            title={t('notify.title.globalSettings')}
                            severity="error"
                        >
                            {t('globalSettings.sessionPolicy.error.load')}
                        </Notify>
                    )}
                    {data && (
                        <TileSections>
                            {SESSION_USER_TYPES.map((userType) => (
                                <TileSections.Section
                                    key={userType}
                                    id={`session-policy-${userType}`}
                                    title={t(`globalSettings.sessionPolicy.${userType}.title`)}
                                >
                                    <UserTypeFields userType={userType} />
                                </TileSections.Section>
                            ))}
                            <TileSections.Section
                                wide
                                id="session-policy-history"
                                title={t('globalSettings.sessionPolicy.history.title')}
                                note={t('globalSettings.sessionPolicy.history.hint')}
                            >
                                <HistoryTable history={history} isLoading={isHistoryLoading} error={historyError} />
                            </TileSections.Section>
                        </TileSections>
                    )}
                </>
            )}
        </CardEditable>
    );
};

export const SessionPolicySettingsCardContainer = () => {
    const { isSuperAdmin } = useUserRoles();
    const settings = useSessionPolicySettings(isSuperAdmin);
    if (!isSuperAdmin) return null;
    return (
        <SessionPolicySettingsCard
            data={settings.data}
            isLoading={settings.isLoading}
            isSaving={settings.isSaving}
            error={settings.error}
            history={settings.history}
            isHistoryLoading={settings.isHistoryLoading}
            historyError={settings.historyError}
            onSave={(values, options) =>
                settings.save(values, {
                    onError: (failure) => {
                        if (failure instanceof Error && failure.message === FETCH_ERRORS.CONFLICT) return;
                        options?.onError?.();
                    },
                })
            }
        />
    );
};
