import { runtimeConfig } from '../../config/runtimeConfig';
import type { TourDefinition } from './types';
import { adminIntroductionTour } from './tours/adminIntroductionTour';
import { contractSignatureTour } from './tours/contractSignatureTour';
import { registrationJourneysTour } from './tours/registrationJourneysTour';
import { responsibilityCascadeTour } from './tours/responsibilityCascadeTour';
import { tenantAdminTours } from './tours/tenantAdminTours';

/**
 * Representative Admin tour for Storybook review only. Concrete Admin tours
 * are enabled in production only after their content and target flow are
 * separately accepted (epic decision — see the TOUR-02 sub-issue).
 */
export const adminDemoTour: TourDefinition = {
    id: 'admin-demo-tour',
    version: 1,
    surface: 'admin',
    audiences: ['tenant_admin', 'platform_admin'],
    titleKey: 'productTour.adminTour.title',
    summaryKey: 'productTour.adminTour.summary',
    steps: [
        {
            id: 'welcome',
            target: '',
            placement: 'center',
            titleKey: 'productTour.adminTour.welcome.title',
            contentKey: 'productTour.adminTour.welcome.content',
        },
        {
            id: 'navigation',
            target: 'admin-navigation',
            placement: 'right',
            titleKey: 'productTour.adminTour.navigation.title',
            contentKey: 'productTour.adminTour.navigation.content',
        },
    ],
};

/** Only offer exercises whose underlying workspace is accessible to this account. */
export const isAdminTourAvailable = (
    tour: TourDefinition,
    hasJourneySettingsScope: boolean,
    journeysEnabled = runtimeConfig.journeysEnabled,
    hasCounsellorLinksAccess = true,
): boolean => {
    if (tour.id === 'counsellor-accounts') return hasCounsellorLinksAccess;
    return tour.id !== registrationJourneysTour.id || (journeysEnabled && hasJourneySettingsScope);
};

/** Tours enabled in the running admin app, in the order the launcher lists them. */
export const adminTours: TourDefinition[] = [
    adminIntroductionTour,
    responsibilityCascadeTour,
    ...tenantAdminTours,
    contractSignatureTour,
    registrationJourneysTour,
];
