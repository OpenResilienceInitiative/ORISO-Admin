import { describe, expect, it } from 'vite-plus/test';
import productTourInformal from '../../locales/de@informal/productTour.json';
import translationDe from '../../locales/de/translation.json';
import translationEn from '../../locales/en/translation.json';
import { adminTours } from './tourDefinitions';
import { toursForAudience } from './tourAudience';
import { describeTour } from './tourLauncherFacts';
import type { TourAudience } from './types';

const de = translationDe as Record<string, string>;
const en = translationEn as Record<string, string>;
const informal = productTourInformal as Record<string, string>;
const idsFor = (audience: TourAudience) =>
    toursForAudience(adminTours, audience)
        .map(({ id }) => id)
        .filter((id) => id !== 'registration-journeys');

// Frank (9 Dec): fewer tours, plain task names, and each admin only sees the tours of their own job.
describe('admin tour catalogue', () => {
    it('gives a Träger admin nine tours instead of eleven', () => {
        expect(idsFor('tenant_admin')).toEqual([
            'admin-introduction',
            'responsibility-cascade',
            'tenant-admins-add',
            'counsellor-accounts',
            'accounts-edit-delete',
            'tenant-legal-texts',
            'tenant-appearance',
            'feature-access',
            'agency-go-live',
        ]);
    });

    it('keeps the Träger-only jobs (legal texts, contract documents, going live) away from platform admins', () => {
        expect(idsFor('platform_admin')).toEqual([
            'admin-introduction',
            'responsibility-cascade',
            'tenant-admins-add',
            'counsellor-accounts',
            'accounts-edit-delete',
            'tenant-appearance',
            'feature-access',
        ]);
    });

    it('gives a centre admin the orientation only', () => {
        expect(idsFor('agency_admin')).toEqual(['admin-introduction', 'responsibility-cascade']);
    });

    it('folds the contract signing practice into getting a centre ready', () => {
        const goLive = adminTours.find(({ id }) => id === 'agency-go-live');
        const ids = goLive?.steps.map(({ id }) => id) ?? [];
        expect(ids.indexOf('contract-signing')).toBe(ids.indexOf('contract') + 1);
        expect(goLive?.steps.find(({ id }) => id === 'contract-signing')).toMatchObject({
            preview: 'dpa-signature-practice',
            inertPage: true,
        });
        expect(adminTours.some(({ id }) => id === 'contract-signature')).toBe(false);
    });

    it("folds a centre's own legal texts into the one legal-texts tour", () => {
        const legal = adminTours.find(({ id }) => id === 'tenant-legal-texts');
        const ids = legal?.steps.map(({ id }) => id) ?? [];
        expect(ids).toEqual(
            expect.arrayContaining(['for-agency', 'agency-open-imprint', 'agency-adopt', 'agency-department']),
        );
        expect(ids.indexOf('agency-adopt')).toBeGreaterThan(ids.indexOf('for-agency'));
        expect(ids.at(-1)).toBe('done');
        expect(new Set(ids).size).toBe(ids.length);
        expect(adminTours.some(({ id }) => id === 'agency-legal-texts')).toBe(false);
    });

    it('reopens the centre imprint when an admin continues at one of its steps', () => {
        const legal = adminTours.find(({ id }) => id === 'tenant-legal-texts');
        ['agency-adopt', 'agency-department'].forEach((stepId) =>
            expect(legal?.steps.find(({ id }) => id === stepId)?.resumeVia, stepId).toBe('agency-open-imprint'),
        );
    });

    it.each([
        ['admin-introduction', 'Sich zurechtfinden'],
        ['tenant-admins-add', 'Weitere Admins ins Team holen'],
        ['counsellor-accounts', 'Beratende ins Team holen'],
        ['accounts-edit-delete', 'Konten ändern oder löschen'],
        ['tenant-legal-texts', 'Impressum und Datenschutz veröffentlichen'],
        ['tenant-appearance', 'Logo, Farben und Sprachen festlegen'],
        ['feature-access', 'Festlegen, was Stellen anbieten'],
        ['agency-go-live', 'Eine Beratungsstelle startklar machen'],
    ])('names %s after the task: "%s"', (id, title) => {
        const tour = adminTours.find((candidate) => candidate.id === id);
        expect(de[tour?.titleKey ?? '']).toBe(title);
        expect(en[tour?.titleKey ?? '']?.trim()).toBeTruthy();
        expect(informal[tour?.titleKey ?? '']).toBe(title);
    });

    it('shows every board text in informal German, which falls back to English, not to formal German', () => {
        const boardKeys = [
            ...adminTours
                .filter(({ id }) => id !== 'registration-journeys')
                .flatMap((tour) => [tour.titleKey, tour.summaryKey]),
            ...Object.keys(de).filter(
                (key) => key.startsWith('productTour.launcher.') || key.startsWith('productTour.overview.'),
            ),
        ];
        expect(boardKeys.filter((key) => !informal[key]?.trim())).toEqual([]);
    });

    it('never uses the abbreviation "AVV" in what the tours say', () => {
        const keys = adminTours.flatMap((tour) => [
            tour.titleKey,
            tour.summaryKey,
            ...tour.steps.flatMap((step) => [step.titleKey, step.contentKey]),
        ]);
        const withAvv = keys.filter((key) => /\bAVV\b/.test(`${de[key] ?? ''} ${informal[key] ?? ''}`));
        expect(withAvv).toEqual([]);
    });

    it.each(['tenant-legal-texts', 'agency-go-live'])(
        'offers %s again to admins who finished it, because it gained steps',
        (id) => {
            expect(adminTours.find((tour) => tour.id === id)?.version).toBe(2);
        },
    );

    it('counts only the steps that teach something, not the clicks that open a page', () => {
        const goLive = adminTours.find(({ id }) => id === 'agency-go-live');
        const clicks = goLive?.steps.filter((step) => step.advanceOn).length ?? 0;
        expect(clicks).toBeGreaterThan(0);
        expect(describeTour(goLive!, 'not_started').totalSteps).toBe((goLive?.steps.length ?? 0) - clicks);
    });
});
