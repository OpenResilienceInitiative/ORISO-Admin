import routePathNames from '../../../appConfig';

/**
 * The configuration log tab. Its route comes with the Logs pages (ORISO-Admin#1368); until it is
 * registered, a link would open "page not found", so the values show their date as plain text.
 */
const ROUTES: Partial<Record<string, string>> = routePathNames;
export const CONFIGURATION_LOG_PATH = ROUTES.configurationLogs;
