import { keycloakAuthPath, runtimeConfig } from './config/runtimeConfig';
import getLocationVariables from './utils/getLocationVariables';
import { SUPPORTED_LANGUAGE_CODES } from './constants/supportedLanguages';

export const CSRF_WHITELIST_HEADER: string = runtimeConfig.csrfWhitelistHeader;

const { subdomain } = getLocationVariables();

export const mainURL = runtimeConfig.apiBaseUrl;
export const appURL = runtimeConfig.appBaseUrl;
/** APP_URL exactly as configured; '' when unset (unlike `appURL`, no API fallback). */
export const configuredAppURL = runtimeConfig.configuredAppUrl;
export const matrixURL = runtimeConfig.matrixBaseUrl;
const userServiceURL = runtimeConfig.userServiceOrigin;
const agencyServiceURL = runtimeConfig.agencyServiceOrigin;
export const tenantServiceURL = runtimeConfig.tenantServiceOrigin;
const consultingTypeServiceURL = runtimeConfig.consultingTypeServiceOrigin;
export const addonServiceURL = runtimeConfig.addonServiceOrigin;

export const clusterFeatureFlags = {
    useApiClusterSettings: true, // Fetch server settings from /service/settings
};

export const supportedLanguages = [...SUPPORTED_LANGUAGE_CODES];

export const agencyDataAgencyId = (agencyId: string) => `${agencyServiceURL}/service/agencyadmin/agencies/${agencyId}`;
export const agencyEndpointBase = `${agencyServiceURL}/service/agencyadmin/agencies`;
// Case sharing model changes per Beratungsstelle (ORISO-Frontend#2494): `?agencyId=&page=0-based&perPage=`.
export const caseSharingChangesEndpoint = `${agencyEndpointBase}/case-sharing-changes`;
/** Träger → Beratungsstellen template distribution (ORISO-AgencyService#303). */
export const agencyLegalProposalDistributionsEndpoint = `${agencyServiceURL}/service/agencyadmin/legal-proposal-distributions`;
export const agencyPostcodeRangeEndpointBase = `${agencyServiceURL}/service/agencyadmin/postcoderanges`;
// TEN-INV ID allocation (#569/#570), wired to the REAL backend contracts:
// live validation is aggregated in UserService (U3), next-free stepping goes
// to the owning services (TenantService U1 / AgencyService U2). Reservation
// itself is server-side on invite creation (allocation modes on
// POST /useradmin/account-invites) — the Admin UI never reserves directly.
export const agencyIdNextFreeEndpoint = `${agencyServiceURL}/service/agencyadmin/agencyids/next-free`;
export const consultantsHasAgencyEndpoint = (agencyId: string) =>
    `${userServiceURL}/service/useradmin/agencies/${agencyId}/consultants`;
/** What deleting a counselling centre takes with it (ORISO-Admin#1524). */
export const agencyDeletionPreviewEndpoint = (agencyId: string | number) =>
    `${userServiceURL}/service/useradmin/agencies/${agencyId}/deletion`;
export const consultingTypeEndpoint = `${consultingTypeServiceURL}/service/consultingtypes`;
export const accountStatusEndpoint = (accountId: string) =>
    `${userServiceURL}/service/useradmin/accounts/${encodeURIComponent(accountId)}/status`;
export const erstantwortDefaultsEndpoint = `${userServiceURL}/service/useradmin/erstantwort/defaults`;
/** Platform admin's own Erstantwort texts (Settings → Begrüßung), above the built-in default. */
/** A Beratungsstelle's own Erstantwort texts: `${erstantwortAgencyEndpoint}/{agencyId}`. */
export const erstantwortAgencyEndpoint = `${userServiceURL}/service/useradmin/erstantwort/agencies`;
export const erstantwortPlatformEndpoint = `${userServiceURL}/service/useradmin/erstantwort/platform`;
/** Journeys per conversation type and the layers of Träger and Beratungsstelle (ADR-036 part E, ORISO-UserService#1689). */
export const journeysEndpoint = `${userServiceURL}/service/useradmin/journeys`;
export const journeyImageURL = (imageId: string) =>
    `${userServiceURL}/service/users/journeys/images/${encodeURIComponent(imageId)}`;
export const counselorEndpoint = `${userServiceURL}/service/useradmin/consultants`;
/** Advice seekers for the admin interface: GET lists, DELETE /{id} marks one for deletion (ORISO-Admin#1521). */
export const adviceSeekerAdminEndpoint = `${userServiceURL}/service/useradmin/askers`;
// Unauthenticated client error intake (OBS-P3, ORISO-Helm#62): logs into
// SigNoz via UserService's existing structured logger.
export const errorReportEndpoint = `${userServiceURL}/service/error-reports`;
export const agencyAdminEndpoint = `${userServiceURL}/service/useradmin/agencyadmins`;
export const grantConsultantIdentityEndpoint = (adminId: string) =>
    `${userServiceURL}/service/useradmin/admins/${adminId}/grant-consultant-identity`;
export const loginEndpoint = keycloakAuthPath('/protocol/openid-connect/token');
export const logoutEndpoint = keycloakAuthPath('/protocol/openid-connect/logout');
export const tenantEndpoint = `${tenantServiceURL}/service/tenant/`;
/** What a Träger still holds, counted before it is deleted (ORISO-Admin#1525). */
export const tenantDeletionPreviewEndpoint = (tenantId: number) =>
    `${userServiceURL}/service/useradmin/tenants/${tenantId}/deletion-blockers`;
export const tenantAccessEndpoint = `${tenantServiceURL}/service/tenant/access`;
export const tenantAdminEndpoint = `${tenantServiceURL}/service/tenantadmin`;
/**
 * Names-only lookups for the statistics page (ORISO-UserService#1666): every Träger (without the
 * platform, id 0) and every Beratungsstelle with its Träger. Open to platform admins and
 * Statistik-Leser·innen, who may not read the admin lists.
 */
export const statisticsTenantNamesEndpoint = `${tenantServiceURL}/service/tenantadmin/statistics/names`;
export const statisticsAgencyNamesEndpoint = `${agencyServiceURL}/service/agencies/statistics/names`;
// See agencyIdNextFreeEndpoint above — tenant-ID space (U1).
export const tenantIdNextFreeEndpoint = `${tenantServiceURL}/service/tenantadmin/tenant-ids/next-free`;
// Aggregated tenant/agency ID live validation (UserService U3):
// GET ?tenantId=&agencyId= -> per-ID FREE/RESERVED/ASSIGNED or SERVICE_ERROR.
export const idAllocationValidationEndpoint = `${userServiceURL}/service/useradmin/id-allocation`;
export const serverSettingsEndpoint = `${consultingTypeServiceURL}/service/settings`;
export const serverSettingsAdminEndpoint = `${consultingTypeServiceURL}/service/settingsadmin`;
export const smtpSyncStatusEndpoint = `${serverSettingsAdminEndpoint}/smtp-sync-status`;
export const baseTenantPublicEndpoint = `${tenantServiceURL}/service/tenant/public`;
export const tenantPublicEndpoint = `${baseTenantPublicEndpoint}/${subdomain}`;
export const topicEndpoint = `${consultingTypeServiceURL}/service/topic/`;
export const topicAdminEndpoint = `${agencyServiceURL}/service/topicadmin`;
export const tenantAdminsEndpoint = `${userServiceURL}/service/useradmin/tenantadmins`;
// ORISO-Admin#1534: contact person per Beratungsstelle and the Träger default.
export const agencyContactPersonEndpoint = (agencyId: number | string) =>
    `${userServiceURL}/service/useradmin/agencies/${agencyId}/contactperson`;
export const tenantContactPersonEndpoint = (tenantId: number | string) =>
    `${userServiceURL}/service/useradmin/tenants/${tenantId}/contactperson`;
export const agencyContactCoverageEndpoint = `${userServiceURL}/service/useradmin/agencycontacts/coverage`;
export const tenantAdminsSearchEndpoint = `${userServiceURL}/service/useradmin/tenantadmins/search`;
/** Statistik-Leser·innen (ORISO-UserService#1666): platform admin only, same DTOs as the tenant admins. */
export const statisticsReadersEndpoint = `${userServiceURL}/service/useradmin/statisticsreaders`;
export const statisticsReadersSearchEndpoint = `${statisticsReadersEndpoint}/search`;
export const twoFactorAuth = `${userServiceURL}/service/users/2fa`;
export const twoFactorAuthApp = `${userServiceURL}/service/users/2fa/app`;
export const twoFactorAuthAppEmail = `${userServiceURL}/service/users/2fa/email`;
export const accountInactivityActivityEndpoint = `${userServiceURL}/service/users/account-inactivity/activity`;
// Temporary accounts from direct links (ORISO-Admin#1241, ORISO-UserService#1476): platform admin only.
export const temporaryAccountSettingsEndpoint = `${userServiceURL}/service/users/admin/temporary-account-settings`;
export const deletionSettingsEndpoint = `${userServiceURL}/service/useradmin/deletion-settings`;
export const userDataEndpoint = `${userServiceURL}/service/users/data`;
export const userAdminDataEndpoint = `${userServiceURL}/service/useradmin/data`;
export const userPasswordChangeEndpoint = `${userServiceURL}/service/users/password/change`;
export const tutorialProgressEndpoint = `${userServiceURL}/service/users/tutorials/progress`;
export const passwordResetRequestEndpoint = `${userServiceURL}/service/users/password-reset/request`;
export const passwordResetConfirmEndpoint = `${userServiceURL}/service/users/password-reset/confirm`;
// Public (unauthenticated) account-invite base (TEN-INV, #569/#571). The accept
// endpoint `{token}/accept` already lives here (UserService AccountInviteController);
// the U3/U6 onboarding endpoints (`{token}/onboarding[...]`) follow the same
// convention and get verified against the UserService wiring chunks.
export const publicAccountInvitesEndpoint = `${userServiceURL}/service/users/account-invites`;
export const serviceNoticeDraftsEndpoint = `${userServiceURL}/service/users/admin/service-notices/drafts`;
export const globalSmtpTestEmailEndpoint = `${userServiceURL}/service/users/system-notification-emails/test`;
export const globalSmtpPlatformSettingsEndpoint = `${userServiceURL}/service/users/system-notification-emails/platform-settings`;
export const usersConsultantEndpoint = `${userServiceURL}/service/users/consultants`;
export const usersConsultantsSearchEndpoint = `${userServiceURL}/service/users/consultants/search`;
export const supervisorLogsEndpoint = `${userServiceURL}/service/users/supervisors/logs`;
export const caseHandoverLogsEndpoint = `${userServiceURL}/service/users/case-handover/logs`;
export const caseHandoverReasonPoliciesEndpoint = `${userServiceURL}/service/users/case-handover/reason-policies`;
export const inactiveAccountAuditLogsEndpoint = `${userServiceURL}/service/users/inactive-accounts/audit-logs`;
export const deletionAuditLogsEndpoint = `${userServiceURL}/service/users/deletion-audit-logs`;
export const agencyAdminsSearchEndpoint = `${userServiceURL}/service/useradmin/agencyadmins/search`;
export const adminListPreferencesEndpoint = `${userServiceURL}/service/useradmin/list-preferences`;
export const adminStatisticsDashboardEndpoint = `${userServiceURL}/service/useradmin/statistics/dashboard`;
export const adminStatisticsSettingsEndpoint = `${userServiceURL}/service/useradmin/statistics/settings`;
export const tutorialStatisticsEndpoint = `${userServiceURL}/service/useradmin/statistics/tutorials`;
export const invitelinksEndpoint = `${userServiceURL}/service/useradmin/invitelinks`;
export const accountInvitesEndpoint = `${userServiceURL}/service/useradmin/account-invites`;
export const dpaConfirmationsEndpoint = `${userServiceURL}/service/useradmin/dpa-confirmations`;
export const selfAssignmentsEndpoint = `${userServiceURL}/service/useradmin/self-assignments`;
export const inviteEmailTemplatesEndpoint = `${userServiceURL}/service/useradmin/invite-email-templates`;
export const dpaInviteEmailEndpoint = `${userServiceURL}/service/useradmin/dpa-invites/email`;
export const dpaInvitePreviewEndpoint = `${userServiceURL}/service/useradmin/dpa-invites/preview`;
export const addonServiceEndpoint = `${addonServiceURL}/service/addons`;
export const XHRheader = { AcceptLanguage: 'de' };

/*
 * routes
 */
const routePathNames = {
    root: '/admin',
    /** Start page for every role (ORISO-Admin#1323). */
    home: '/admin/home',
    login: '/admin/login',
    passwordReset: '/admin/password-reset',
    passwordResetConfirm: '/admin/password-reset/confirm',
    /**
     * Public tenant-admin onboarding (TEN-INV U8, #571). The emailed invite
     * link is `{acceptBaseUrl}/{rawToken}` (UserService AccountInviteService),
     * so the route takes the raw token as a path segment.
     */
    tenantOnboarding: '/admin/tenant-onboarding',
    /**
     * Public counsellor onboarding wizard (#997). Counsellor invite links land
     * here (UserService InviteAcceptUrlBuilder) instead of the app-layer
     * acceptance page; the raw token is the trailing path segment.
     */
    counsellorOnboarding: '/admin/counsellor-onboarding',
    themeSettings: '/admin/theme-settings',
    serviceNotices: '/admin/theme-settings/service-notices',
    globalSettings: '/admin/global-settings',
    permissionsSettings: '/admin/theme-settings/permissions',
    users: '/admin/users',
    consultants: '/admin/users/consultants',
    adviceSeekers: '/admin/users/advice-seekers',
    agency: '/admin/agency',
    agencyAdmins: '/admin/users/agency-admins',
    agencyEdit: '/admin/agency/edit',
    agencyAdd: '/admin/agency/add',
    agencyAddGeneral: '/admin/agency/add/general',
    topics: '/admin/topics',
    statistic: '/admin/statistic',
    addons: '/admin/addons',
    /** Add-on apps with an entry of their own in the navigation (`admin.navigation`). */
    addonApps: '/admin/addon-apps',
    statisticPreview: '/admin/statistic-preview',
    logs: '/admin/logs',
    caseHandoverLogs: '/admin/logs/case-handover',
    caseSharingLogs: '/admin/logs/case-sharing',
    inactiveAccountAuditLogs: '/admin/logs/inactive-accounts',
    deletionAuditLogs: '/admin/logs/deletions',
    addonAuditLogs: '/admin/logs/addons',
    userProfile: '/admin/profil/',
    termsAndConditions: '/admin/agb',
    imprint: '/impressum',
    privacy: '/datenschutz',
    tenants: '/admin/tenants',
    usersTenants: '/admin/users/tenants',
    tenantAdmins: '/admin/users/tenant-admins',
    platformAdmins: '/admin/users/platform-admins',
    statisticsReaders: '/admin/users/statistics-readers',
    links: '/admin/links',
    linksTenants: '/admin/links/tenants',
    linksCounsellor: '/admin/links/counsellor',
    /** Old address of the live-chat links; redirects to Funktionszugriff (ORISO-Admin#1321). */
    linksExternalInbounds: '/admin/links/external-inbounds',
};

export default routePathNames;
