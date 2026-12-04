import { describe, expect, it } from 'vite-plus/test';
import { adminTours } from '../tourDefinitions';
import { toursForAudience } from '../tourAudience';
import { agencyLegalTour, tenantLegalTour } from './tenantAdminTours';

describe('legal tour exercises', () => {
    it('offers the AVV exercise to platform and tenant administrators', () => {
        const practice = expect.objectContaining({
            id: 'contract-signature',
            steps: expect.arrayContaining([
                expect.objectContaining({ id: 'practice', preview: 'dpa-signature-practice', inertPage: true }),
            ]),
        });

        expect(toursForAudience(adminTours, 'platform_admin')).toContainEqual(practice);
        expect(toursForAudience(adminTours, 'tenant_admin')).toContainEqual(practice);
        expect(toursForAudience(adminTours, 'agency_admin').some(({ id }) => id === 'contract-signature')).toBe(false);
    });

    it.each([tenantLegalTour, agencyLegalTour])(
        'offers the matching sample comparison via the editor toolbar in $id',
        (tour) => {
            const step = tour.steps.find(({ id }) => id === 'compare');
            expect(step).toMatchObject({
                target: expect.stringMatching(/legal-tools$/),
                preview: 'legal-template-compare',
                inertPage: true,
            });
            expect(step?.advanceOn).toBeUndefined();
        },
    );
});
