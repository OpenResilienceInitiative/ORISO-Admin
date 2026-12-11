import { useTranslation } from 'react-i18next';
import { useSupervisorLogsData } from '../../../hooks/useSupervisorLogsData';
import { supervisorRow } from '../common/logRows';
import { LogTabView } from '../common/LogTabView';
import { placeLabels } from '../common/placeLabels';
import { useLogFilters } from '../common/useLogFilters';

const SUPERVISION_TYPES = ['ADDED', 'REPLACED', 'REMOVED'];

/**
 * Supervision: who attached, removed or replaced a supervisor, when, by whom and why (#2494 *6), in the
 * common log pattern (ORISO-Admin#1368). A swap is one entry, old → new.
 */
export const SupervisorLogsPage = () => {
    const { t } = useTranslation();
    const filters = useLogFilters();
    const query = useSupervisorLogsData({ page: filters.page, perPage: filters.perPage, filters: filters.filters });
    const entries = query.data?.data ?? [];

    return (
        <LogTabView
            title={t('sidebar.supervisorLogs')}
            intro={t('logs.intro.supervision')}
            typeOptions={SUPERVISION_TYPES.map((value) => ({ value, label: t(`logs.supervisors.action.${value}`) }))}
            filters={filters}
            query={query}
            rows={entries.map((entry) => supervisorRow(entry, t))}
            total={query.data?.total ?? 0}
            {...placeLabels(entries, filters.filters)}
        />
    );
};

export default SupervisorLogsPage;
