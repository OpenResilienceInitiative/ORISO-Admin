import { lazyNamed } from './lazyNamed';

export const LazyTenantSettingsLayout = lazyNamed(() => import('./TenantSettings'), 'TenantSettingsLayout');
export const LazyTopicList = lazyNamed(() => import('./Topics/List/TopicList'), 'TopicList');
export const LazyTopicSettingsPage = lazyNamed(() => import('./TenantSettings/TopicSettings'), 'TopicSettingsPage');
export const LazyStatistic = lazyNamed(() => import('./Statistic'), 'Statistic');
export const LazyHomePage = lazyNamed(() => import('./Home/HomePage'), 'HomePage');
export const LazyUserProfile = lazyNamed(() => import('./Profile/UserProfile'), 'UserProfile');
export const LazyAgencySetupPage = lazyNamed(() => import('./Agency/AgencySetupPage'), 'AgencySetupPage');
export const LazyAgencyList = lazyNamed(() => import('./Agency/List'), 'AgencyList');
export const LazyTenantsList = lazyNamed(() => import('./Tenants/List'), 'TenantsList');
export const LazyAgencyPageEdit = lazyNamed(() => import('./Agency/Edit'), 'AgencyPageEdit');
export const LazyUsersList = lazyNamed(() => import('./users/List'), 'UsersList');
export const LazyUserEditOrAdd = lazyNamed(() => import('./users/Edit'), 'UserEditOrAdd');
export const LazyGeneralSettingsPage = lazyNamed(
    () => import('./TenantSettings/GeneralSettings'),
    'GeneralSettingsPage',
);
export const LazyLegalSettingsPage = lazyNamed(() => import('./TenantSettings/LegalSettings'), 'LegalSettingsPage');
export const LazyTopicEditOrAdd = lazyNamed(() => import('./Topics/Edit'), 'TopicEditOrAdd');
export const LazyTenantEditOrAdd = lazyNamed(() => import('./Tenants/Edit'), 'TenantEditOrAdd');
export const LazyTenantAdminEditOrAdd = lazyNamed(() => import('./users/TenantAdminEdit'), 'TenantAdminEditOrAdd');
export const LazyStatisticsReaderEditOrAdd = lazyNamed(
    () => import('./users/StatisticsReaderEdit'),
    'StatisticsReaderEditOrAdd',
);
export const LazyGeneralTenantSettings = lazyNamed(() => import('./Tenants/Edit/General'), 'GeneralTenantSettings');
export const LazyTenantThemeSettings = lazyNamed(() => import('./Tenants/Edit/ThemeSettings'), 'TenantThemeSettings');
export const LazyTenantErstantwortSettings = lazyNamed(
    () => import('./Tenants/Edit/ErstantwortSettings'),
    'TenantErstantwortSettings',
);
export const LazyTenantSmtpSettings = lazyNamed(() => import('./Tenants/Edit/SmtpSettings'), 'TenantSmtpSettings');
export const LazyTenantAppSettings = lazyNamed(() => import('./Tenants/Edit/AppSettings'), 'TenantAppSettings');
export const LazyTenantGlobalSettings = lazyNamed(
    () => import('./Tenants/Edit/GlobalSettings'),
    'TenantGlobalSettings',
);
export const LazySingleLegalSettings = lazyNamed(() => import('./Tenants/Edit/LegalSettings'), 'SingleLegalSettings');
export const LazyAppSettingsPage = lazyNamed(() => import('./TenantSettings/AppSettings'), 'AppSettingsPage');
export const LazyErstantwortSettingsPage = lazyNamed(
    () => import('./TenantSettings/ErstantwortSettings'),
    'ErstantwortSettingsPage',
);
export const LazyGreetingSettingsPage = lazyNamed(
    () => import('./TenantSettings/GreetingSettings'),
    'GreetingSettingsPage',
);
export const LazyPermissionsSettingsPage = lazyNamed(
    () => import('./TenantSettings/PermissionsSettings'),
    'PermissionsSettingsPage',
);
export const LazyUnifiedSmtpSettingsPage = lazyNamed(
    () => import('./TenantSettings/UnifiedSmtpSettings'),
    'UnifiedSmtpSettingsPage',
);
export const LazyServiceNoticesPage = lazyNamed(() => import('./TenantSettings/ServiceNotices'), 'ServiceNoticesPage');
export const LazySupervisorLogsPage = lazyNamed(() => import('./Logs/SupervisorLogs'), 'SupervisorLogsPage');
export const LazyCaseHandoverLogsPage = lazyNamed(() => import('./Logs/CaseHandoverLogs'), 'CaseHandoverLogsPage');
export const LazyCaseSharingLogsPage = lazyNamed(() => import('./Logs/CaseSharingLogs'), 'CaseSharingLogsPage');
export const LazyConfigurationLogsPage = lazyNamed(() => import('./Logs/ConfigurationLogs'), 'ConfigurationLogsPage');
export const LazyInactiveAccountAuditLogsPage = lazyNamed(
    () => import('./Logs/InactiveAccountAuditLogs'),
    'InactiveAccountAuditLogsPage',
);
export const LazyDeletionAuditLogsPage = lazyNamed(() => import('./Logs/DeletionAuditLogs'), 'DeletionAuditLogsPage');
export const LazyAddonAuditLogsPage = lazyNamed(() => import('./Logs/AddonAuditLogs'), 'AddonAuditLogsPage');
export const LazyLinksPage = lazyNamed(() => import('./Links'), 'LinksPage');
export const LazyLinksIndexRedirect = lazyNamed(() => import('./Links'), 'LinksIndexRedirect');
export const LazyTenantInvitesTab = lazyNamed(() => import('./Links/AccountInvitesTab'), 'TenantInvitesTab');
export const LazyCounsellorInvitesTab = lazyNamed(() => import('./Links/AccountInvitesTab'), 'CounsellorInvitesTab');
export const LazyGlobalLoginSettingsPage = lazyNamed(() => import('./GlobalSettings'), 'GlobalLoginSettingsPage');
export const LazyAddonsLayout = lazyNamed(() => import('./Addons'), 'AddonsLayout');
export const LazyAddonsOverview = lazyNamed(() => import('./Addons'), 'AddonsOverview');
export const LazyAddonAdminPage = lazyNamed(() => import('./Addons'), 'AddonAdminPage');
export const LazyAddonNavigationPage = lazyNamed(() => import('./Addons'), 'AddonNavigationPage');
