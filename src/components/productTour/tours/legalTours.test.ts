import { describe, expect, it } from 'vite-plus/test';
import i18n from '../../../i18n';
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

    it('uses informal German for the AVV tour and each stage of the exercise', () => {
        const t = i18n.getFixedT('de@informal');
        const keys = Object.keys(i18n.getResourceBundle('de', 'translations')).filter(
            (key) =>
                key.startsWith('productTour.contractSignature.') ||
                key.startsWith('productTour.preview.dpa-signature-practice.'),
        );

        expect(keys).toEqual(
            expect.arrayContaining([
                'productTour.contractSignature.title',
                'productTour.preview.dpa-signature-practice.renewal.expired',
            ]),
        );
        keys.forEach((key) => expect(t(key, { returnDetails: true }), key).toMatchObject({ usedLng: 'de@informal' }));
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
