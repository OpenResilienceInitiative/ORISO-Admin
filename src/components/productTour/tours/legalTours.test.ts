import { describe, expect, it } from 'vite-plus/test';
import i18n from '../../../i18n';
import { adminTours } from '../tourDefinitions';
import { toursForAudience } from '../tourAudience';
import { agencyLegalTour, tenantLegalTour } from './tenantAdminTours';

describe('legal tour exercises', () => {
    it('offers the contract signing exercise to Träger admins only, inside getting a centre ready', () => {
        const practice = expect.objectContaining({
            id: 'agency-go-live',
            steps: expect.arrayContaining([
                expect.objectContaining({ id: 'contract-signing', preview: 'dpa-signature-practice', inertPage: true }),
            ]),
        });

        expect(toursForAudience(adminTours, 'tenant_admin')).toContainEqual(practice);
        expect(toursForAudience(adminTours, 'platform_admin').some(({ id }) => id === 'agency-go-live')).toBe(false);
        expect(toursForAudience(adminTours, 'agency_admin').some(({ id }) => id === 'agency-go-live')).toBe(false);
    });

    it('uses informal German for the signing step and each stage of the exercise', () => {
        const t = i18n.getFixedT('de@informal');
        const keys = Object.keys(i18n.getResourceBundle('de', 'translations')).filter(
            (key) =>
                key.startsWith('productTour.goLive.step.contract-signing.') ||
                key.startsWith('productTour.preview.dpa-signature-practice.'),
        );

        expect(keys).toEqual(
            expect.arrayContaining([
                'productTour.goLive.step.contract-signing.title',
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
