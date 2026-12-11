import { useTranslation } from 'react-i18next';
import { useCaseSharingLogsData } from '../../../hooks/useCaseSharingLogsData';
import { caseSharingRow } from '../common/logRows';
import { LogTabView } from '../common/LogTabView';
import { placeLabels } from '../common/placeLabels';
import { useLogFilters } from '../common/useLogFilters';

const CASE_SHARING_SOURCES = ['AGENCY_SETTINGS', 'AGENCY_TYPE', 'AGENCY_CREATED'];

/**
 * Fallteilung: which case sharing model applied in which Beratungsstelle from when (ORISO-Frontend#2494), in
 * the common log pattern (ORISO-Admin#1368). Every case keeps the model it started under; a switch only
 * affects new cases. Read-only, newest first.
 */
export const CaseSharingLogsPage = () => {
    const { t } = useTranslation();
    const filters = useLogFilters();
    const query = useCaseSharingLogsData({ page: filters.page, perPage: filters.perPage, filters: filters.filters });
    const entries = query.data?.entries ?? [];

    return (
        <LogTabView
            title={t('sidebar.caseSharingLogs')}
            intro={t('logs.intro.sharing')}
            typeOptions={CASE_SHARING_SOURCES.map((value) => ({ value, label: t(`caseSharingLogs.source.${value}`) }))}
            filters={filters}
            query={query}
            rows={entries.map((entry) => caseSharingRow(entry, t))}
            total={query.data?.total ?? 0}
            {...placeLabels(entries, filters.filters)}
        />
    );
};

export default CaseSharingLogsPage;
