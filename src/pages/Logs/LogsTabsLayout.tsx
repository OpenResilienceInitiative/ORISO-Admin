import { useMemo } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
// The bundled person_search_filled.svg is a 5%-opacity illustration, not a tab glyph.
import PersonSearchIcon from '@mui/icons-material/PersonSearchOutlined';
import HistoryIcon from '@mui/icons-material/HistoryOutlined';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import { Page } from '../../components/Page';
import { AdminSegmentedTabs, AdminSegmentedTabItem } from '../../components/AdminSegmentedTabs/AdminSegmentedTabs';
import { useRegisterMobileNav } from '../../components/AdminMobileNav/MobileNavContext';
import { useIsDesktopLayout } from '../../hooks/useIsDesktopLayout.hook';
import routePathNames from '../../appConfig';
import { LogScopeContext, type LogScope } from './common/LogScopeContext';
import { ReactComponent as PowerOffIcon } from '../../resources/img/svg/power_off.svg';
import { ReactComponent as FaceNodIcon } from '../../resources/img/svg/face_nod.svg';
import { ReactComponent as DeleteIcon } from '../../resources/img/svg/delete.svg';
import { ReactComponent as AddonsIcon } from '../../resources/img/svg/nav-glyphs/addons.svg';

interface LogsTabsLayoutProps {
    /** Supervision audit — same rights as the case-handover log, platform admin included (ORISO-Admin#1368). */
    showSupervisor: boolean;
    /** Case-handover audit requires the case-handover admin permission. */
    showCaseHandover: boolean;
    /** Case sharing model per Beratungsstelle over time: admins who may edit Beratungsstellen. */
    showCaseSharing?: boolean;
    /** Inactive-account audit: platform and Träger admins (ORISO-Admin#1368). */
    showInactive: boolean;
    /** Deletion log (who deleted what) is platform-admin only. */
    showDeletion: boolean;
    /** Add-on audit entries follow the Add-ons section's visibility. */
    showAddons?: boolean;
    /** Changes of the global settings: every admin role (ADR-049 D4, ORISO-Admin#1368). */
    showConfiguration?: boolean;
    /** Whose entries the admin reads; the tab pages show it in the filter bar (ORISO-Admin#1368). */
    scope?: LogScope;
}

const PLATFORM_SCOPE: LogScope = { kind: 'platform', agencyPicker: true };

/**
 * The single "Logs" section: one page, URL-driven tabs, and only the tabs the current admin may
 * access. Every role — platform admin, Träger admin, Beratungsstellen-Admin — gets the same shape;
 * splitting these views over separate nav entries is what made the menu look duplicated
 * (ORISO-Admin#84). The child route renders in the Outlet.
 */
export const LogsTabsLayout = ({
    showSupervisor,
    showCaseHandover,
    showCaseSharing = false,
    showInactive,
    showDeletion,
    showAddons = false,
    showConfiguration = false,
    scope = PLATFORM_SCOPE,
}: LogsTabsLayoutProps) => {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const isDesktopLayout = useIsDesktopLayout();

    const tabs: AdminSegmentedTabItem[] = [];
    if (showCaseHandover) {
        tabs.push({
            id: 'case-handover',
            label: t('sidebar.caseHandoverLogs', String(t('caseHandoverLogs.title'))),
            icon: <FaceNodIcon />,
            to: routePathNames.caseHandoverLogs,
        });
    }
    if (showSupervisor) {
        tabs.push({
            id: 'supervisors',
            label: t('sidebar.supervisorLogs', String(t('logs.supervisors.subTitle'))),
            icon: <PersonSearchIcon />,
            to: routePathNames.logs,
            // `/admin/logs` is a prefix of every sibling tab route — without an exact match the
            // supervision tab would stay highlighted on the case-handover and inactive tabs. It keeps
            // that address for existing links; the tab order puts Fallübergaben first (ORISO-Admin#1368).
            end: true,
        });
    }
    if (showCaseSharing) {
        tabs.push({
            id: 'case-sharing',
            label: t('sidebar.caseSharingLogs', String(t('caseSharingLogs.title'))),
            icon: <HistoryIcon />,
            to: routePathNames.caseSharingLogs,
        });
    }
    if (showInactive) {
        tabs.push({
            id: 'inactive',
            label: t('sidebar.inactiveAudit', String(t('inactiveAudit.title'))),
            icon: <PowerOffIcon />,
            to: routePathNames.inactiveAccountAuditLogs,
        });
    }

    if (showDeletion) {
        tabs.push({
            id: 'deletions',
            label: t('sidebar.deletionAudit', String(t('deletionAudit.title'))),
            icon: <DeleteIcon />,
            to: routePathNames.deletionAuditLogs,
        });
    }

    if (showAddons) {
        tabs.push({
            id: 'addons',
            label: t('sidebar.addonAudit', String(t('addonAudit.title'))),
            icon: <AddonsIcon />,
            to: routePathNames.addonAuditLogs,
        });
    }

    if (showConfiguration) {
        tabs.push({
            id: 'configuration',
            label: t('sidebar.configurationLogs', String(t('logs.configuration.title'))),
            icon: <SettingsIcon />,
            to: routePathNames.configurationLogs,
        });
    }

    const navigableTabs = tabs.filter((tab) => tab.to);

    const activeSubsectionKey = useMemo(() => {
        // Honour `end: true` on the supervision landing so `/admin/logs` does
        // not stay active on every sibling under that prefix.
        const matches = navigableTabs.filter((tab) => {
            if (!tab.to) {
                return false;
            }
            if (tab.end) {
                return pathname === tab.to;
            }
            return pathname === tab.to || pathname.startsWith(`${tab.to}/`);
        });

        return matches.sort((a, b) => (b.to?.length ?? 0) - (a.to?.length ?? 0))[0]?.to;
    }, [navigableTabs, pathname]);

    useRegisterMobileNav(
        'logs-sections',
        navigableTabs.length > 1
            ? {
                  subsections: navigableTabs.map((tab) => ({
                      key: tab.to as string,
                      label: tab.label,
                      to: tab.to,
                  })),
                  activeSubsectionKey,
              }
            : null,
    );

    return (
        <Page>
            {tabs.length > 0 && isDesktopLayout && (
                <Page.Title>
                    <AdminSegmentedTabs ariaLabel={String(t('logs.title'))} items={tabs} />
                </Page.Title>
            )}
            <LogScopeContext.Provider value={scope}>
                <Outlet />
            </LogScopeContext.Provider>
        </Page>
    );
};

export default LogsTabsLayout;
