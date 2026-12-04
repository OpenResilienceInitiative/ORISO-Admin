import { describe, expect, it } from 'vite-plus/test';
import { getRelatedAdminTours } from './tourConnections';
import { tenantAdminTours } from './tours/tenantAdminTours';

describe('optional connections', () => {
    it('lists only accessible destinations and explains the benefit of each', () => {
        const tours = tenantAdminTours.filter((tour) => tour.id !== 'counsellor-accounts');
        const result = getRelatedAdminTours('tenant-admins-add', tours);
        expect(result.map(({ tour, benefitKey }) => [tour.id, benefitKey])).toEqual([
            ['accounts-edit-delete', 'productTour.connection.accounts-edit-delete'],
        ]);
    });

    it('offers no invented destination for an unknown tour', () => {
        expect(getRelatedAdminTours('unknown', tenantAdminTours)).toEqual([]);
    });
});
