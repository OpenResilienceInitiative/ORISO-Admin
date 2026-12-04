import routePathNames from '../../../appConfig';
import type { TourDefinition } from '../types';

export const registrationJourneysTour: TourDefinition = {
    id: 'registration-journeys',
    version: 1,
    surface: 'admin',
    audiences: ['tenant_admin', 'platform_admin'],
    titleKey: 'productTour.journey.title',
    summaryKey: 'productTour.journey.summary',
    steps: [
        {
            id: 'phases',
            target: '',
            placement: 'center',
            route: routePathNames.permissionsSettings,
            titleKey: 'productTour.journey.phases.title',
            contentKey: 'productTour.journey.phases.content',
        },
        {
            id: 'find',
            target: 'permissions-oneOnOne section-oneOnOne-journeys-head',
            optional: true,
            titleKey: 'productTour.journey.find.title',
            contentKey: 'productTour.journey.find.content',
        },
        {
            id: 'practice',
            target: '',
            placement: 'center',
            titleKey: 'productTour.journey.practice.title',
            contentKey: 'productTour.journey.practice.content',
            preview: 'journey-practice',
            inertPage: true,
        },
    ],
};
