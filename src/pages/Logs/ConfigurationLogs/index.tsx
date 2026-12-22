import { useTranslation } from 'react-i18next';
import { useConfigurationLogsData } from '../../../hooks/useConfigurationLogsData';
import { LogTabView } from '../common/LogTabView';
import { useLogFilters } from '../common/useLogFilters';
import { CONFIGURATION_SETTING_KEYS, configurationRow } from './configurationRows';

const NO_TYPES: string[] = [];
const RECORDED_KEYS: ReadonlySet<string> = new Set(CONFIGURATION_SETTING_KEYS);

/**
 * Konfiguration (ORISO-Admin#1368): who changed which global setting, when, from what to what, and for whom it
 * applies. It is the one home of the change history of the "Löschen" settings; the card links its "Gilt seit …"
 * here with `?settingKey=`. The settings are global and every admin reads the same entries, so there is no
 * Träger or Beratungsstelle filter and no "Sie sehen Einträge von …".
 */
export const ConfigurationLogsPage = () => {
    const { t } = useTranslation();
    const filters = useLogFilters({ types: NO_TYPES, agencyFilter: false, tenantFilter: false, settingFilter: true });
    const query = useConfigurationLogsData({ page: filters.page, perPage: filters.perPage, filters: filters.filters });
    const entries = query.data?.entries ?? [];
    // The Löschen card also links settings this log does not record yet (session policy, inactivity, temporary
    // accounts): say so, instead of "Keine Einträge", which would read as "never changed".
    const { settingKey } = filters.filters;
    const notRecorded = settingKey ? !RECORDED_KEYS.has(settingKey) : false;

    return (
        <LogTabView
            title={t('logs.configuration.title')}
            intro={t('logs.intro.configuration')}
            typeOptions={[]}
            agencyFilter={false}
            tenantFilter={false}
            settingOptions={CONFIGURATION_SETTING_KEYS.map((value) => ({
                value,
                label: t(`logs.configuration.setting.${value}`),
            }))}
            columnLabels={{
                traeger: t('logs.configuration.columns.area'),
                agency: t('logs.configuration.columns.setting'),
                subject: t('logs.configuration.columns.appliesTo'),
            }}
            emptyMessage={
                notRecorded
                    ? {
                          title: t('logs.configuration.notRecorded.title'),
                          hint: t('logs.configuration.notRecorded.hint'),
                      }
                    : undefined
            }
            filters={filters}
            query={query}
            rows={entries.map((entry) => configurationRow(entry, t))}
            total={query.data?.total ?? 0}
        />
    );
};

export default ConfigurationLogsPage;
