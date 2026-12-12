import { describe, expect, it } from 'vite-plus/test';
import translationDe from '../../locales/de/translation.json';
import translationEn from '../../locales/en/translation.json';
import { registrationJourneyTranslations } from '../../locales/registrationJourneyTranslations';
import { SUPPORTED_LANGUAGES } from '../../utils/language';
import { tourPreviewKeys } from './previews/tourPreviews';
import { adminDemoTour, adminTours, isAdminTourAvailable } from './tourDefinitions';

describe('admin tour definitions', () => {
    it('ships the admin introduction first, then the Träger walkthroughs', () => {
        expect(adminTours[0].id).toBe('admin-introduction');
        expect(adminTours.map((tour) => tour.id)).toContain('tenant-legal-texts');
        expect(new Set(adminTours.map(({ id }) => id)).size).toBe(adminTours.length);
    });

    it('offers the registration journeys only when journeys are enabled for a platform or scoped Träger admin', () => {
        const journeyTour = adminTours.find((tour) => tour.id === 'registration-journeys')!;
        expect(journeyTour.audiences).toEqual(['tenant_admin', 'platform_admin']);
        expect(isAdminTourAvailable(journeyTour, true, true)).toBe(true);
        expect(isAdminTourAvailable(journeyTour, true, false)).toBe(false);
        expect(isAdminTourAvailable(journeyTour, false, true)).toBe(false);
        expect(isAdminTourAvailable(adminTours[0], false, false)).toBe(true);
    });

    it('provides localised text for every registration-journey step and its exercise', () => {
        const journeyTour = adminTours.find((tour) => tour.id === 'registration-journeys')!;
        const keys = [
            journeyTour.titleKey,
            journeyTour.summaryKey,
            ...journeyTour.steps.flatMap(({ titleKey, contentKey }) => [titleKey, contentKey]),
            ...Object.values(tourPreviewKeys('journey-practice')),
        ];
        SUPPORTED_LANGUAGES.forEach((language) => {
            const resourceKeys = Object.keys(registrationJourneyTranslations(language));
            keys.forEach((key) => expect(resourceKeys, `missing ${language} key ${key}`).toContain(key));
        });
    });

    it('provides a representative demo tour for Storybook review only', () => {
        expect(adminDemoTour.surface).toBe('admin');
        expect(adminDemoTour.audiences).toContain('tenant_admin');
        expect(adminDemoTour.steps.length).toBeGreaterThanOrEqual(2);
    });

    it('uses only i18n keys that exist in both admin bundles (flat keys)', () => {
        const de = translationDe as Record<string, string>;
        const en = translationEn as Record<string, string>;
        const keys = [
            adminDemoTour.titleKey,
            adminDemoTour.summaryKey,
            ...adminDemoTour.steps.flatMap((step) => [step.titleKey, step.contentKey]),
        ];
        keys.forEach((key) => {
            expect(typeof de[key], `missing DE key ${key}`).toBe('string');
            expect(typeof en[key], `missing EN key ${key}`).toBe('string');
        });
    });
});
