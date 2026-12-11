import { useTranslation } from 'react-i18next';
import { useInactiveAccountAuditLogsData } from '../../../hooks/useInactiveAccountAuditLogsData';
import { toIntlLocale } from '../../../utils/language';
import { inactiveAccountRow } from '../common/logRows';
import { LogTabView } from '../common/LogTabView';
import { useLogFilters } from '../common/useLogFilters';

const ACCOUNT_ROLES = ['CONSULTANT', 'ASKER', 'ADMIN'];

/**
 * Inaktivität: accounts that triggered an inactivity notice (Security-06), in the common log pattern
 * (ORISO-Admin#1368). The platform admin reads every Träger, a Träger admin their own. Accounts appear by
 * name, never by ID; the recipient's e-mail address is never shown.
 */
export const InactiveAccountAuditLogsPage = () => {
    const { t, i18n } = useTranslation();
    const filters = useLogFilters();
    const query = useInactiveAccountAuditLogsData({
        page: filters.page,
        perPage: filters.perPage,
        filters: filters.filters,
    });
    const entries = query.data?.data ?? [];
    const formatDay = (iso: string) => new Date(iso).toLocaleDateString(toIntlLocale(i18n.language));

    return (
        <LogTabView
            title={t('sidebar.inactiveAudit')}
            intro={t('logs.intro.inactive')}
            agencyFilter={false}
            typeOptions={ACCOUNT_ROLES.map((value) => ({ value, label: t(`inactiveAudit.role.${value}`) }))}
            filters={filters}
            query={query}
            rows={entries.map((entry) => inactiveAccountRow(entry, t, formatDay))}
            total={query.data?.total ?? 0}
            tenantLabel={
                entries.find((entry) => entry.accountTenantId === filters.filters.tenantId)?.accountTenantName ?? null
            }
        />
    );
};

export default InactiveAccountAuditLogsPage;
