import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { SessionPolicyChange } from '../../../types/SessionPolicySettings';
import { toIntlLocale } from '../../../utils/language';
import { DataTable, DataTableCell, DataTableHeader, DataTableRow } from '../../DataTable';
import { M3Button } from '../../M3Button';
import { Notify } from '../../Notify';
import { toSessionPolicyPeriods, type SessionPolicyPeriod } from './sessionPolicyHistory';
import styles from './styles.module.scss';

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

export const SessionPolicyHistory = ({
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
