import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import TextField from '@mui/material/TextField';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterDisclosure } from '../../../components/FilterDisclosure';
import { M3Button } from '../../../components/M3Button';
import { M3Select } from '../../../components/M3Select';
import { M3Tooltip } from '../../../components/M3Tooltip';
import { useMeasuredListLayout, type ListBands } from '../../../hooks/useMeasuredListLayout';
import { AgencySelect, TenantSelect } from '../../Addons/RemoteSearchSelect';
import { activeFilterCount, type LogFilters } from '../common/logFilters';
import type { LogScope } from '../common/LogScopeContext';
import styles from './logFilterBar.module.scss';

/**
 * Container widths below which the one-row bar folds behind the "Filter" button (docs/responsive-tables.md).
 * Checked in Chromium on LogFilterBar.stories.tsx in de-DE: at 940px the six controls (Von, Bis, Träger,
 * Beratungsstelle, Typ, Zurücksetzen) stay inside the container in one row (AtRowThreshold), one pixel below
 * the bar folds (JustBelowRowThreshold). The inactivity log has five controls and folds below 760px.
 * Re-check when controls change.
 */
export const LOG_FILTER_BAR_BANDS: ListBands = { phoneBelow: 940, wideFrom: 940 };
export const LOG_FILTER_BAR_BANDS_WITHOUT_AGENCY: ListBands = { phoneBelow: 760, wideFrom: 760 };

export interface LogFilterOption {
    value: string;
    label: string;
}

export interface LogFilterBarProps {
    filters: LogFilters;
    /** One or more filters changed; the page goes back to page 1. */
    onChange: (next: Partial<LogFilters>) => void;
    onReset: () => void;
    /** The types this log knows, already translated. */
    typeOptions: LogFilterOption[];
    /** Whose entries the admin reads: platform admins choose the Träger, everyone else sees it locked. */
    scope: LogScope;
    /** False for a log without Beratungsstelle (the inactivity log). */
    agencyFilter?: boolean;
    /** Names for a Träger or Beratungsstelle that came in through the URL, before the picker has loaded. */
    tenantLabel?: string | null;
    agencyLabel?: string | null;
}

/**
 * The one filter bar of every log tab (ORISO-Admin#1368, decision 1A): Von, Bis, Träger, Beratungsstelle,
 * Typ and Zurücksetzen in one always visible row. Where the row does not fit its container (phone, narrow
 * panel), it folds behind the "Filter" button, which counts the active filters. The state lives in the URL;
 * this component only shows and changes it.
 */
export const LogFilterBar = ({
    filters,
    onChange,
    onReset,
    typeOptions,
    scope,
    agencyFilter = true,
    tenantLabel,
    agencyLabel,
}: LogFilterBarProps) => {
    const { t } = useTranslation();
    const containerRef = useRef<HTMLDivElement>(null);
    const layout = useMeasuredListLayout(
        containerRef,
        agencyFilter ? LOG_FILTER_BAR_BANDS : LOG_FILTER_BAR_BANDS_WITHOUT_AGENCY,
    );
    const folded = layout === 'phone';
    const activeCount = activeFilterCount(filters);
    const platform = scope.kind === 'platform';

    const dateField = (key: 'from' | 'to', label: string, bounds: { min?: string; max?: string }) => (
        <TextField
            type="date"
            size="small"
            className={styles.date}
            label={label}
            value={filters[key]}
            onChange={(event) => onChange({ [key]: event.target.value })}
            slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: bounds.min || undefined, max: bounds.max || undefined },
            }}
        />
    );

    const lockedTenant = (
        <M3Tooltip className={styles.lockedWrap} text={t('logs.filters.locked')}>
            {/* Not a control: focusable only so the tooltip explains the lock by keyboard as well. */}
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <span className={styles.locked} tabIndex={0} data-testid="log-filter-tenant-locked">
                <LockOutlinedIcon className={styles.lockIcon} aria-hidden />
                <span className={styles.lockedLabel}>{t('logs.filters.traeger')}</span>
                <span className={styles.lockedValue}>{scope.tenantName || t('logs.filters.traegerOwn')}</span>
            </span>
        </M3Tooltip>
    );

    const fields: ReactNode = (
        <>
            {dateField('from', t('logs.filters.from'), { max: filters.to })}
            {dateField('to', t('logs.filters.to'), { min: filters.from })}
            {platform ? (
                <TenantSelect
                    className={styles.select}
                    ariaLabel={t('logs.filters.traeger')}
                    placeholder={t('logs.filters.traegerAll')}
                    allowClear
                    value={filters.tenantId}
                    selectedOption={
                        filters.tenantId != null
                            ? { id: filters.tenantId, name: tenantLabel || String(filters.tenantId) }
                            : null
                    }
                    // A Beratungsstelle belongs to one Träger: a new Träger drops it.
                    onChange={(option) => onChange({ tenantId: option?.id ?? null, agencyId: null })}
                />
            ) : (
                lockedTenant
            )}
            {agencyFilter && (
                <AgencySelect
                    className={styles.select}
                    // The agency search is scoped by the server: a Beratungsstellen-Admin finds only their own.
                    tenantId={platform ? filters.tenantId ?? undefined : undefined}
                    ariaLabel={t('logs.filters.agency')}
                    placeholder={t(scope.kind === 'agency' ? 'logs.filters.agencyMine' : 'logs.filters.agencyAll')}
                    allowClear
                    value={filters.agencyId}
                    selectedOption={
                        filters.agencyId != null
                            ? { id: filters.agencyId, name: agencyLabel || String(filters.agencyId) }
                            : null
                    }
                    onChange={(option) => onChange({ agencyId: option?.id ?? null })}
                />
            )}
            <M3Select
                className={styles.select}
                mode="multiple"
                allowClear
                maxTagCount="responsive"
                aria-label={t('logs.filters.type')}
                placeholder={t('logs.filters.typeAll')}
                value={filters.types}
                options={typeOptions}
                onChange={(types: string[]) => onChange({ types })}
            />
        </>
    );

    const reset = (
        <M3Button variant="text" disabled={activeCount === 0} onClick={onReset}>
            {t('logs.filters.clear')}
        </M3Button>
    );

    return (
        <div ref={containerRef} className={styles.root} data-layout={folded ? 'folded' : 'row'}>
            {folded ? (
                <FilterDisclosure
                    className={styles.disclosure}
                    groupLabel={t('logs.filters.label')}
                    activeCount={activeCount}
                    defaultOpen={activeCount > 0}
                    trailing={activeCount > 0 && reset}
                >
                    <div className={styles.stack}>{fields}</div>
                </FilterDisclosure>
            ) : (
                <fieldset aria-label={t('logs.filters.label')} className={styles.row}>
                    {fields}
                    {reset}
                </fieldset>
            )}
        </div>
    );
};

export default LogFilterBar;
