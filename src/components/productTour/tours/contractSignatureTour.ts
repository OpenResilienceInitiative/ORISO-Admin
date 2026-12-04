import routePathNames from '../../../appConfig';
import type { TourDefinition } from '../types';

export const contractSignatureTour: TourDefinition = {
    id: 'contract-signature',
    version: 1,
    surface: 'admin',
    audiences: ['tenant_admin', 'platform_admin'],
    titleKey: 'productTour.contractSignature.title',
    summaryKey: 'productTour.contractSignature.summary',
    steps: [
        {
            id: 'intro',
            route: `${routePathNames.themeSettings}/legal`,
            placement: 'center',
            target: '',
            titleKey: 'productTour.contractSignature.step.intro.title',
            contentKey: 'productTour.contractSignature.step.intro.content',
        },
        {
            id: 'practice',
            placement: 'center',
            target: '',
            preview: 'dpa-signature-practice',
            inertPage: true,
            titleKey: 'productTour.contractSignature.step.practice.title',
            contentKey: 'productTour.contractSignature.step.practice.content',
        },
        {
            id: 'done',
            placement: 'center',
            target: '',
            titleKey: 'productTour.contractSignature.step.done.title',
            contentKey: 'productTour.contractSignature.step.done.content',
        },
    ],
};
