import { describe, expect, it } from 'vite-plus/test';
import productTourInformal from '../../../locales/de@informal/productTour.json';
import translationDe from '../../../locales/de/translation.json';
import translationEn from '../../../locales/en/translation.json';
import productTourFr from '../../../locales/fr/productTour.json';
import productTourRu from '../../../locales/ru/productTour.json';
import productTourTi from '../../../locales/ti/productTour.json';
import productTourTr from '../../../locales/tr/productTour.json';
import { tourPreviewKeys } from '../previews/tourPreviews';
import { FIRST_AGENCY_PARAM } from '../tourRouteParams';
import { counsellorAccountsTour, tenantAdminsTour, tenantAdminTours } from './tenantAdminTours';

// The UserService accepts only these step ids in progress writes (TutorialProgressService).
const STEP_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const de = translationDe as Record<string, string>;
const en = translationEn as Record<string, string>;

describe('tenant admin walkthroughs', () => {
    it('lets admins practise both ways of adding a tenant admin while the real forms stay inert', () => {
        expect(tenantAdminsTour.steps.filter((step) => step.preview)).toEqual([
            expect.objectContaining({
                id: 'form',
                target: 'user-form',
                preview: 'tenant-admin-create-practice',
                inertPage: true,
            }),
            expect.objectContaining({
                id: 'invite-form',
                target: 'invite-panel',
                preview: 'tenant-admin-invite-practice',
                inertPage: true,
            }),
        ]);
        tenantAdminsTour.steps
            .filter((step) => step.preview)
            .forEach((step) => {
                expect(step.advanceOn).toBeUndefined();
            });
    });

    it('explains the actual progress track and offers a voluntary counsellor tour', () => {
        expect(tenantAdminsTour.steps.find((step) => step.id === 'progress')).toEqual(
            expect.objectContaining({ target: 'invite-row-progress', optional: true }),
        );
        expect(tenantAdminsTour.steps.find((step) => step.id === 'row-actions')).toEqual(
            expect.objectContaining({ target: 'invite-row-actions', optional: true }),
        );
        expect(tenantAdminsTour.followUp?.tourId).toBe(counsellorAccountsTour.id);
    });

    it.each([
        ['de', de],
        ['en', en],
        ['de@informal', productTourInformal],
        ['fr', productTourFr],
        ['ru', productTourRu],
        ['tr', productTourTr],
        ['ti', productTourTi],
    ] as const)('has localized content for the full tenant admin tour in %s', (_locale, translations) => {
        const dictionary: Record<string, string> = translations;
        const keys = [
            tenantAdminsTour.titleKey,
            tenantAdminsTour.summaryKey,
            tenantAdminsTour.followUp?.labelKey ?? '',
            ...tenantAdminsTour.steps.flatMap(({ titleKey, contentKey }) => [titleKey, contentKey]),
        ];
        keys.forEach((key) => expect(dictionary[key], key).toBeTruthy());
    });

    it('ships the eight Träger journeys with unique ids', () => {
        const ids = tenantAdminTours.map((tour) => tour.id);
        expect(ids).toEqual([
            'tenant-admins-add',
            'counsellor-accounts',
            'accounts-edit-delete',
            'tenant-legal-texts',
            'agency-legal-texts',
            'tenant-appearance',
            'feature-access',
            'agency-go-live',
        ]);
    });

    it.each(tenantAdminTours.map((tour) => [tour.id, tour] as const))(
        '%s: step ids are unique and accepted by the progress API',
        (_id, tour) => {
            const stepIds = tour.steps.map((step) => step.id);
            expect(new Set(stepIds).size).toBe(stepIds.length);
            stepIds.forEach((stepId) => expect(stepId).toMatch(STEP_ID));
        },
    );

    it.each(tenantAdminTours.map((tour) => [tour.id, tour] as const))(
        '%s: every text exists in German and English',
        (_id, tour) => {
            const keys = [
                tour.titleKey,
                tour.summaryKey,
                ...tour.steps.flatMap((step) => [step.titleKey, step.contentKey]),
                ...tour.steps.flatMap((step) => {
                    if (!step.preview) {
                        return [];
                    }
                    const preview = tourPreviewKeys(step.preview);
                    return [preview.buttonKey, preview.titleKey, preview.descriptionKey];
                }),
            ];
            keys.forEach((key) => {
                expect(typeof de[key], `missing DE key ${key}`).toBe('string');
                expect(typeof en[key], `missing EN key ${key}`).toBe('string');
            });
        },
    );

    it.each(tenantAdminTours.map((tour) => [tour.id, tour] as const))(
        '%s: opens with a centred intro and ends with a centred summary',
        (_id, tour) => {
            const first = tour.steps[0];
            const last = tour.steps[tour.steps.length - 1];
            expect(first.id).toBe('intro');
            expect(first.route).toBeTruthy();
            expect(first.target).toBe('');
            expect(last.id).toBe('done');
            expect(last.target).toBe('');
        },
    );

    it('lets the admin click only navigation, "edit" and menu openers, never save, publish, send or delete', () => {
        // The clicked control is the last name of a scoped target (`invite-send split-menu` is the arrow that
        // only opens the send options).
        const clickTargets = tenantAdminTours.flatMap((tour) =>
            tour.steps.filter((step) => step.advanceOn).map((step) => step.target.split(' ').pop() ?? ''),
        );
        expect(clickTargets.length).toBeGreaterThan(0);
        clickTargets.forEach((target) => {
            expect(target).not.toMatch(/save|publish|send|delete|forward/);
            expect(target).toMatch(/^(admin-nav-|tab-)|(-open|users-new|-row-edit|legal-edit|split-menu)$/);
        });
    });

    it('gives the step after a sidebar click its own route, so Back and phones still land there', () => {
        tenantAdminTours.forEach((tour) => {
            tour.steps.forEach((step, index) => {
                const previous = tour.steps[index - 1];
                // A tab click needs no route: the tabs exist on every page of the section.
                const tabClick = step.advanceOn && step.target.startsWith('tab-');
                if (previous?.advanceOn && previous.target.startsWith('admin-nav-') && !tabClick) {
                    expect(step.route, `${tour.id}/${step.id}`).toBeTruthy();
                }
            });
        });
    });

    it('runs the per-centre tours on the first centre of the list', () => {
        const centreRoutes = tenantAdminTours
            .flatMap((tour) => tour.steps)
            .map((step) => step.route)
            .filter((route): route is string => Boolean(route?.includes(FIRST_AGENCY_PARAM)));
        expect(centreRoutes.length).toBeGreaterThan(0);
    });
});
