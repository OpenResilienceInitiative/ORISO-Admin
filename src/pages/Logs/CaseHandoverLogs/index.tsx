import { useTranslation } from 'react-i18next';
import { useCaseHandoverLogsData } from '../../../hooks/useCaseHandoverLogsData';
import { caseHandoverRow } from '../common/logRows';
import { LogTabView } from '../common/LogTabView';
import { placeLabels } from '../common/placeLabels';
import { useLogFilters } from '../common/useLogFilters';
import { CASE_HANDOVER_STATUSES, statusTranslationKey } from './caseHandoverLogLabels';

/**
 * Fallübergaben: the audit trail of case-handover requests (who, when, reason, outcome — 2026-07-04 decision,
 * see ORISO-UserService/CONTEXT.md) in the common log pattern (ORISO-Admin#1368). The reason policies are
 * configured under Einstellungen → Berechtigungen.
 */
export const CaseHandoverLogsPage = () => {
    const { t } = useTranslation();
    const filters = useLogFilters();
    const query = useCaseHandoverLogsData({ page: filters.page, perPage: filters.perPage, filters: filters.filters });
    const entries = query.data?.data ?? [];

    return (
        <LogTabView
            title={t('sidebar.caseHandoverLogs')}
            intro={t('logs.intro.handover')}
            typeOptions={CASE_HANDOVER_STATUSES.map((value) => ({ value, label: t(statusTranslationKey(value)) }))}
            filters={filters}
            query={query}
            rows={entries.map((entry) => caseHandoverRow(entry, t))}
            total={query.data?.total ?? 0}
            {...placeLabels(entries, filters.filters)}
        />
    );
};

export default CaseHandoverLogsPage;
