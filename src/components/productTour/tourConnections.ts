import type { TourDefinition } from './types';

/** Optional next tasks. Order reflects the nearest practical next action. */
const destinations = new Map(
    Object.entries({
        'admin-introduction': ['tenant-admins-add', 'feature-access'],
        'tenant-admins-add': ['counsellor-accounts', 'accounts-edit-delete'],
        'counsellor-accounts': ['accounts-edit-delete', 'agency-go-live'],
        'accounts-edit-delete': ['counsellor-accounts', 'tenant-admins-add'],
        'tenant-legal-texts': ['contract-signature', 'agency-legal-texts'],
        'agency-legal-texts': ['tenant-legal-texts', 'agency-go-live'],
        'contract-signature': ['tenant-legal-texts', 'agency-go-live'],
        'tenant-appearance': ['feature-access', 'agency-go-live'],
        'feature-access': ['registration-journeys', 'agency-go-live'],
        'registration-journeys': ['feature-access', 'agency-go-live'],
        'agency-go-live': ['agency-legal-texts', 'counsellor-accounts'],
    }),
);

export const getRelatedAdminTours = (tourId: string, available: readonly TourDefinition[]) =>
    (destinations.get(tourId) ?? []).flatMap((id) => {
        const tour = available.find((candidate) => candidate.id === id);
        return tour ? [{ tour, benefitKey: `productTour.connection.${id}` }] : [];
    });
