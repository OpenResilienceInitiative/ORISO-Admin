import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterDisclosure } from '../../../components/FilterDisclosure';
import { FloatingLabelSelect } from '../../../components/FloatingLabelSelect';
import { M3Button } from '../../../components/M3Button';
import { M3Tooltip } from '../../../components/M3Tooltip';
import { ScopeChip } from '../../../components/UserTable/ScopeChip';
import { ScopeContextBar } from '../../../components/UserTable/ScopeContextBar';
import { ScopeFilter, type ScopeFilterOption } from '../../../components/UserTable/ScopeFilter';
import { useAgenciesData } from '../../../hooks/useAgencysData';
import { useMeasuredListLayout, type ListBands } from '../../../hooks/useMeasuredListLayout';
import { useTenantsData } from '../../../hooks/useTenantsData';
import { activeFilterCount, type LogFilters } from '../common/logFilters';
import type { LogScope } from '../common/LogScopeContext';
import { LogDateField } from './LogDateField';
import styles from './logFilterBar.module.scss';

/**
 * Container widths below which the one-row bar folds behind the "Filter" button (docs/responsive-tables.md).
 * Checked in Chromium on LogFilterBar.stories.tsx in de-DE: at 1100px the six controls (Von, Bis, Träger,
 * Beratungsstelle, Typ, Zurücksetzen) stay inside the container in one row (AtRowThreshold), one pixel below
 * the bar folds (JustBelowRowThreshold). The inactivity log has five controls and folds below 900px.
 * Re-check when controls change.
 */
export const LOG_FILTER_BAR_BANDS: ListBands = { phoneBelow: 1100, wideFrom: 1100 };
export const LOG_FILTER_BAR_BANDS_WITHOUT_AGENCY: ListBands = { phoneBelow: 900, wideFrom: 900 };

// Both lists are small; one page is the whole set (as in the user lists' scope filters).
const ALL = 10000;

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
}

const optionId = (id: number | null) => (id == null ? [] : [String(id)]);
const pickedId = ([id]: string[]) => (id ? Number(id) : null);

/**
 * The one filter bar of every log tab (ORISO-Admin#1368, decision 1A): Von, Bis, Träger, Beratungsstelle,
 * Typ and Zurücksetzen in one always visible row. Where the row does not fit its container (phone, narrow
 * panel), it folds behind the "Filter" button, which counts the active filters, and the chosen Träger and
 * Beratungsstelle stay visible as context bars. The Träger and Beratungsstelle pickers are the user lists'
 * `ScopeFilter`; a Träger or Beratungsstellen-Admin sees their Träger as a locked `ScopeChip` (decision 2A).
 */
export const LogFilterBar = ({
    filters,
    onChange,
    onReset,
    typeOptions,
    scope,
    agencyFilter = true,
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
    const showAgency = agencyFilter && scope.agencyPicker;

    const tenantsQuery = useTenantsData({ perPage: ALL, enabled: platform });
    // The AgencyService scopes the list to the caller: a Beratungsstellen-Admin gets only their own.
    const agenciesQuery = useAgenciesData({ pageSize: ALL, enabled: showAgency });

    const tenantOptions: ScopeFilterOption[] = (tenantsQuery.data?.data ?? []).map((tenant) => ({
        id: String(tenant.id),
        name: tenant.name,
    }));
    const agencyOptions: ScopeFilterOption[] = (agenciesQuery.data?.data ?? [])
        .filter((agency) => !platform || filters.tenantId == null || Number(agency.tenantId) === filters.tenantId)
        .map((agency) => ({
            id: String(agency.id),
            name: agency.name,
            detail: [agency.postcode, agency.city].filter(Boolean).join(' '),
        }));
    const tenant = tenantOptions.find((option) => option.id === String(filters.tenantId));
    const agency = agencyOptions.find((option) => option.id === String(filters.agencyId));

    const lockedTenant = (
        <div className={styles.locked} data-testid="log-filter-tenant-locked">
            <M3Tooltip text={t('logs.filters.locked')}>
                {/* Focusable so the reason for the lock can be read by keyboard too. */}
                {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
                <span className={styles.lockedLabel} tabIndex={0} data-testid="log-filter-tenant-lock">
                    <LockOutlinedIcon className={styles.lock} aria-hidden />
                    {t('logs.filters.traeger')}
                </span>
            </M3Tooltip>
            <ScopeChip
                kind="tenant"
                id={scope.tenantId ?? t('logs.values.none')}
                name={scope.tenantName || t('logs.filters.traegerOwn')}
            />
        </div>
    );

    const fields = (
        <>
            <div className={styles.date}>
                <LogDateField
                    label={t('logs.filters.from')}
                    value={filters.from}
                    max={filters.to}
                    onCommit={(from) => onChange({ from })}
                />
            </div>
            <div className={styles.date}>
                <LogDateField
                    label={t('logs.filters.to')}
                    value={filters.to}
                    min={filters.from}
                    onCommit={(to) => onChange({ to })}
                />
            </div>
            <div className={styles.field}>
                {platform ? (
                    <ScopeFilter
                        kind="tenant"
                        options={tenantOptions}
                        loading={tenantsQuery.isLoading}
                        value={optionId(filters.tenantId)}
                        // A Beratungsstelle belongs to one Träger: a new Träger drops it.
                        onChange={(ids) => onChange({ tenantId: pickedId(ids), agencyId: null })}
                    />
                ) : (
                    lockedTenant
                )}
            </div>
            {showAgency && (
                <div className={styles.field}>
                    <ScopeFilter
                        kind="agency"
                        options={agencyOptions}
                        loading={agenciesQuery.isLoading}
                        placeholder={scope.kind === 'agency' ? t('logs.filters.agencyMine') : undefined}
                        value={optionId(filters.agencyId)}
                        onChange={(ids) => onChange({ agencyId: pickedId(ids) })}
                    />
                </div>
            )}
            <div className={styles.field}>
                <FloatingLabelSelect
                    label={t('logs.filters.type')}
                    mode="multiple"
                    allowClear
                    maxTagCount="responsive"
                    aria-label={t('logs.filters.type')}
                    value={filters.types}
                    options={typeOptions}
                    onChange={(types: string[]) => onChange({ types })}
                />
            </div>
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
                <>
                    <FilterDisclosure
                        className={styles.disclosure}
                        groupLabel={t('logs.filters.label')}
                        activeCount={activeCount}
                        defaultOpen={activeCount > 0}
                        trailing={activeCount > 0 && reset}
                    >
                        <div className={styles.stack}>{fields}</div>
                    </FilterDisclosure>
                    {platform && filters.tenantId != null && (
                        <ScopeContextBar
                            kind="tenant"
                            id={filters.tenantId}
                            name={tenant?.name ?? String(filters.tenantId)}
                            onClear={() => onChange({ tenantId: null, agencyId: null })}
                        />
                    )}
                    {showAgency && filters.agencyId != null && (
                        <ScopeContextBar
                            kind="agency"
                            id={filters.agencyId}
                            name={agency?.name ?? String(filters.agencyId)}
                            address={agency?.detail || undefined}
                            onClear={() => onChange({ agencyId: null })}
                        />
                    )}
                </>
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
