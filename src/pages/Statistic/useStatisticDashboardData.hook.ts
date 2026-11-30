import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { FETCH_ERRORS, FETCH_METHODS, fetchData } from '../../api/fetchData';
import getDashboardStatistics from '../../api/statistic/getDashboardStatistics';
import {
    agencyEndpointBase,
    statisticsAgencyNamesEndpoint,
    statisticsTenantNamesEndpoint,
    tenantAdminEndpoint,
    topicAdminEndpoint,
    topicEndpoint,
} from '../../appConfig';
import { useLanguage } from '../../hooks/useLanguage';
import removeEmbedded from '../../utils/removeEmbedded';
import {
    buildStatisticData,
    emptyStatisticData,
    StatisticData,
    type StatisticAgencyEntry,
    withAgencyDrill,
} from './statisticDashboardData';

export type { StatisticAgencyEntry };

const NAME_LOOKUP_PAGE_SIZE = 500;

interface StatisticDashboardDataResult {
    data: StatisticData;
    isLoading: boolean;
    isError: boolean;
    /**
     * The backend answered 503 (its settings cannot be read, UserService#1568). Kept apart from
     * `isError`, and `data` is empty then: figures from an earlier load must not stay on screen.
     */
    isUnavailable: boolean;
    /**
     * A platform admin's look into one Träger (`drillTenantId`): `loading` while its dashboard comes,
     * `unsupported` when the backend answered without that Träger's Beratungsstellen (an older
     * UserService ignores `?tenantId=`), `failed` on an error, `idle` when nothing was asked.
     */
    drill: 'idle' | 'loading' | 'ready' | 'unsupported' | 'failed';
}

/**
 * Name lookups are best effort and must NEVER break the dashboard. The shared api
 * modules (getAgencyData, searchTenantData, getTopicData) call fetchData with a
 * `responseHandling` option, which hard-redirects to /admin/access-denied on 403 —
 * that killed the whole statistics page when e.g. the topicadmin endpoint denied
 * access even though the dashboard data itself had loaded fine.
 *
 * We therefore call fetchData WITHOUT `responseHandling` here: a 403 (or any other
 * failure) rejects locally, is swallowed, and the dashboard falls back to showing
 * raw ids instead of display names.
 */
const fetchNameLookup = async (url: string): Promise<Record<string, string>> => {
    try {
        const result = await fetchData({
            url,
            method: FETCH_METHODS.GET,
            skipAuth: false,
        });
        const rows: Array<{ id?: number | string | null; name?: string }> = Array.isArray(result)
            ? result
            : removeEmbedded(result || {})?.data || [];

        const namesById: Record<string, string> = {};
        rows.forEach((row) => {
            if (row && row.id !== null && row.id !== undefined && row.name) {
                namesById[`${row.id}`] = row.name;
            }
        });

        return namesById;
    } catch {
        return {};
    }
};

const listQuery = `page=1&perPage=${NAME_LOOKUP_PAGE_SIZE}&order=ASC&field=NAME`;

const fetchAgencyNames = () => fetchNameLookup(`${agencyEndpointBase}?q=${encodeURIComponent('*')}&${listQuery}`);

const fetchTenantNames = () =>
    fetchNameLookup(
        `${tenantAdminEndpoint}/search?page=1&perPage=${NAME_LOOKUP_PAGE_SIZE}&query=&field=NAME&order=ASC`,
    );

/**
 * Every Beratungsstelle with its Träger: what a platform admin can pick. Reads every page. A failure
 * is thrown, not turned into an empty list, so the page can say that the list did not load.
 */
const fetchAgencyDirectory = async (): Promise<StatisticAgencyEntry[]> => {
    const entries: StatisticAgencyEntry[] = [];
    for (let page = 1; ; page += 1) {
        // eslint-disable-next-line no-await-in-loop -- pages are read one after another until all are in
        const result = await fetchData({
            url: `${agencyEndpointBase}?q=${encodeURIComponent(
                '*',
            )}&page=${page}&perPage=${NAME_LOOKUP_PAGE_SIZE}&order=ASC&field=NAME`,
            method: FETCH_METHODS.GET,
            skipAuth: false,
        });
        const { data, total } = Array.isArray(result)
            ? { data: result, total: result.length }
            : removeEmbedded(result || {});
        const rows: Array<{ id?: number | null; name?: string; tenantId?: number | null }> = data || [];
        rows.filter((row) => row && row.id != null && row.tenantId != null && row.name).forEach((row) =>
            entries.push({ id: Number(row.id), name: String(row.name), tenantId: Number(row.tenantId) }),
        );
        const read = (page - 1) * NAME_LOOKUP_PAGE_SIZE + rows.length;
        if (Array.isArray(result) || rows.length < NAME_LOOKUP_PAGE_SIZE || !(Number(total) > read)) return entries;
    }
};

/**
 * A Statistik-Leser·in may not read the admin lists (ORISO-UserService#1666); it gets every
 * Beratungsstelle with its Träger from the names-only endpoint, in one unpaged answer. Like the
 * admin directory, a failure is thrown so the page can say that the list did not load.
 */
const fetchReaderAgencyDirectory = async (): Promise<StatisticAgencyEntry[]> => {
    const result = await fetchData({
        url: statisticsAgencyNamesEndpoint,
        method: FETCH_METHODS.GET,
        skipAuth: false,
    });
    const rows: Array<{ id?: number | null; name?: string; tenantId?: number | null }> = Array.isArray(result)
        ? result
        : [];
    return rows
        .filter((row) => row && row.id != null && row.tenantId != null && row.name)
        .map((row) => ({ id: Number(row.id), name: String(row.name), tenantId: Number(row.tenantId) }));
};

/**
 * The Beratungsstellen a platform admin (or a Statistik-Leser·in) can look into. Off for every
 * other role (their dashboard has them).
 */
export const useStatisticAgencyDirectory = (enabled: boolean, isStatisticsReader = false) =>
    useQuery({
        queryKey: isStatisticsReader
            ? ['ADMIN_STATISTICS_AGENCY_DIRECTORY', 'statistics-reader']
            : ['ADMIN_STATISTICS_AGENCY_DIRECTORY'],
        queryFn: isStatisticsReader ? fetchReaderAgencyDirectory : fetchAgencyDirectory,
        enabled,
        staleTime: 5 * 60 * 1000,
        retry: false,
    });

/**
 * The topic admin list is denied to some admin roles (403 for platform admins on dev), which left
 * the "most frequent topic" card showing a bare id. The public topic list has the same ids and names,
 * so it fills the gaps; the admin list wins where both have a name.
 */
const fetchTopicNames = async () => {
    const [adminNames, publicNames] = await Promise.all([
        fetchNameLookup(`${topicAdminEndpoint}/?${listQuery}`),
        fetchNameLookup(`${topicEndpoint}public`),
    ]);

    return { ...publicNames, ...adminNames };
};

// A Statistik-Leser·in reads names only from endpoints opened for it (ORISO-UserService#1666);
// the topic admin list would answer 403, so it is not asked at all. The same goes for every role
// without topic read access, such as a Träger admin (ORISO-Admin#1504).
const fetchReaderTenantNames = () => fetchNameLookup(statisticsTenantNamesEndpoint);
const fetchReaderAgencyNames = () => fetchNameLookup(statisticsAgencyNamesEndpoint);
const fetchPublicTopicNames = () => fetchNameLookup(`${topicEndpoint}public`);

/**
 * Loads the real statistics for the admin dashboard and resolves display names for
 * tenants, agencies and topics. Name lookups are non-fatal — when a lookup fails,
 * ids are shown as fallback labels instead. Only a failure of the dashboard endpoint
 * itself surfaces as an error state.
 */
export const useStatisticDashboardData = ({
    drillTenantId,
    isStatisticsReader = false,
    canReadTopics = true,
}: {
    drillTenantId?: number;
    /** A Statistik-Leser·in: names come from the names-only endpoints (ORISO-UserService#1666). */
    isStatisticsReader?: boolean;
    /** Without topic read access the topic admin list answers 403; only the public list is asked. */
    canReadTopics?: boolean;
} = {}): StatisticDashboardDataResult => {
    // Topic names are resolved server-side from Accept-Language (#564), so the UI language is part of the topic key.
    const { language } = useLanguage();
    const lookupKey = isStatisticsReader ? 'statistics-reader' : 'admin';
    const dashboardQuery = useQuery({
        queryKey: ['ADMIN_STATISTICS_DASHBOARD'],
        queryFn: () => getDashboardStatistics(),
        staleTime: 60 * 1000,
    });

    const isPlatformScope = dashboardQuery.data?.scope === 'PLATFORM';
    const drillQuery = useQuery({
        queryKey: ['ADMIN_STATISTICS_DASHBOARD', drillTenantId],
        queryFn: () => getDashboardStatistics(drillTenantId),
        enabled: isPlatformScope && drillTenantId != null,
        staleTime: 60 * 1000,
        retry: false,
    });
    const drillAnswered = drillQuery.data?.scope === 'TENANT';

    const hasAgencyTargets = Boolean(
        dashboardQuery.data?.targets.some((target) => target.targetType === 'AGENCY') ||
            drillQuery.data?.targets.some((target) => target.targetType === 'AGENCY'),
    );

    // A platform admin's page already reads every Beratungsstelle with its name (the directory, same
    // query key, so one request): its names are used instead of asking the same endpoint again.
    const directoryQuery = useStatisticAgencyDirectory(isPlatformScope, isStatisticsReader);
    const directoryNames = useMemo(
        () =>
            directoryQuery.data &&
            Object.fromEntries(directoryQuery.data.map((agency) => [`${agency.id}`, agency.name])),
        [directoryQuery.data],
    );
    const agenciesQuery = useQuery({
        queryKey: ['ADMIN_STATISTICS_AGENCY_NAMES', lookupKey],
        queryFn: isStatisticsReader ? fetchReaderAgencyNames : fetchAgencyNames,
        enabled: hasAgencyTargets && !isPlatformScope,
        staleTime: 5 * 60 * 1000,
        retry: false,
    });
    const agencyNamesById = isPlatformScope ? directoryNames : agenciesQuery.data;

    const tenantsQuery = useQuery({
        queryKey: ['ADMIN_STATISTICS_TENANT_NAMES', lookupKey],
        queryFn: isStatisticsReader ? fetchReaderTenantNames : fetchTenantNames,
        enabled: isPlatformScope,
        staleTime: 5 * 60 * 1000,
        retry: false,
    });

    const topicsQuery = useQuery({
        queryKey: ['ADMIN_STATISTICS_TOPIC_NAMES', lookupKey, canReadTopics, language],
        queryFn: isStatisticsReader || !canReadTopics ? fetchPublicTopicNames : fetchTopicNames,
        enabled: Boolean(dashboardQuery.data),
        staleTime: 5 * 60 * 1000,
        retry: false,
    });

    const isUnavailable =
        dashboardQuery.isError &&
        dashboardQuery.error instanceof Error &&
        dashboardQuery.error.message === FETCH_ERRORS.SERVICE_UNAVAILABLE;

    const data = useMemo(() => {
        // a failed refresh keeps the last data in the query; after a 503 it is not shown
        if (!dashboardQuery.data || isUnavailable) {
            return emptyStatisticData();
        }

        const lookups = {
            agencyNamesById: agencyNamesById || {},
            tenantNamesById: tenantsQuery.data || {},
            topicNamesById: topicsQuery.data || {},
        };
        const platform = buildStatisticData(dashboardQuery.data, lookups);

        return drillAnswered && drillQuery.data
            ? withAgencyDrill(platform, buildStatisticData(drillQuery.data, lookups))
            : platform;
    }, [
        dashboardQuery.data,
        drillAnswered,
        drillQuery.data,
        isUnavailable,
        agencyNamesById,
        tenantsQuery.data,
        topicsQuery.data,
    ]);

    let drill: StatisticDashboardDataResult['drill'] = 'idle';
    if (isPlatformScope && drillTenantId != null) {
        if (drillQuery.isError) drill = 'failed';
        else if (drillQuery.isLoading) drill = 'loading';
        else drill = drillAnswered ? 'ready' : 'unsupported';
    }

    return {
        data,
        isLoading: dashboardQuery.isLoading,
        isError: dashboardQuery.isError && !isUnavailable,
        isUnavailable,
        drill,
    };
};
