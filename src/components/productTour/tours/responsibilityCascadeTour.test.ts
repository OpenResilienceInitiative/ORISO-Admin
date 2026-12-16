import { describe, expect, it } from 'vite-plus/test';
import productTourInformal from '../../../locales/de@informal/productTour.json';
import translationDe from '../../../locales/de/translation.json';
import translationEn from '../../../locales/en/translation.json';
import { adminTours } from '../tourDefinitions';
import { groupAdminTours } from '../tourLauncherGroups';
import { responsibilityCascadeTour } from './responsibilityCascadeTour';

const catalogues = {
    de: translationDe as Record<string, string>,
    en: translationEn as Record<string, string>,
    informal: productTourInformal as Record<string, string>,
};

describe('responsibility-cascade tour', () => {
    it('explains the platform → Träger → centre cascade to every admin role', () => {
        expect(responsibilityCascadeTour).toMatchObject({
            id: 'responsibility-cascade',
            version: 1,
            surface: 'admin',
            audiences: ['agency_admin', 'tenant_admin', 'platform_admin'],
        });
    });

    it('is offered right after the introduction, in the orientation theme', () => {
        expect(adminTours.slice(0, 2).map(({ id }) => id)).toEqual(['admin-introduction', 'responsibility-cascade']);
        const [orientation] = groupAdminTours(adminTours, []);
        expect(orientation.id).toBe('orientation');
        expect(orientation.tours.map(({ tour }) => tour.id)).toEqual(['admin-introduction', 'responsibility-cascade']);
    });

    it('runs centred, so it never depends on a page a role cannot open', () => {
        expect(responsibilityCascadeTour.steps.every((step) => step.target === '' && !step.route)).toBe(true);
    });

    it('shows the cascade with feature access as the worked example', () => {
        const previews = responsibilityCascadeTour.steps.map((step) => step.preview).filter(Boolean);
        expect(previews).toEqual(['feature-ladder', 'legal-ladder']);
    });

    it.each(Object.entries(catalogues))('has every title and text in %s', (_, catalogue) => {
        const keys = [
            responsibilityCascadeTour.titleKey,
            responsibilityCascadeTour.summaryKey,
            ...responsibilityCascadeTour.steps.flatMap((step) => [step.titleKey, step.contentKey]),
        ];
        expect(keys.filter((key) => !catalogue[key]?.trim())).toEqual([]);
    });
});
