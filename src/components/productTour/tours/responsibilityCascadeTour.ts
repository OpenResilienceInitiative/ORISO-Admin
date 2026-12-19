import type { TourDefinition, TourStep } from '../types';

const step = (id: string, extra: Partial<TourStep> = {}): TourStep => ({
    id,
    target: '',
    placement: 'center',
    titleKey: `productTour.cascade.step.${id}.title`,
    contentKey: `productTour.cascade.step.${id}.content`,
    ...extra,
});

/**
 * Who decides what: platform → Träger → counselling centre, told with feature
 * access as the worked example and legal texts as the second one. Every step is
 * centred and needs no page, so it works for every admin role and layout.
 */
export const responsibilityCascadeTour: TourDefinition = {
    id: 'responsibility-cascade',
    version: 1,
    surface: 'admin',
    audiences: ['agency_admin', 'tenant_admin', 'platform_admin'],
    titleKey: 'productTour.cascade.title',
    summaryKey: 'productTour.cascade.summary',
    steps: [
        step('intro'),
        step('platform'),
        step('tenant'),
        step('agency'),
        step('example', { preview: 'feature-ladder' }),
        step('legal', { preview: 'legal-ladder' }),
        step('done'),
    ],
};
