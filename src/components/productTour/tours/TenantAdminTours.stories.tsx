import { useEffect, type ComponentProps, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, waitFor } from 'storybook/test';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import { ProductTourTooltip } from '../ProductTourTooltip';
import { TourPreviewBody } from '../previews/TourPreviewBody';
import { TOUR_PREVIEW_IDS, tourPreviewKeys } from '../previews/tourPreviews';
import type { TourDefinition } from '../types';
import {
    agencyGoLiveTour,
    agencyLegalTour,
    appearanceTour,
    counsellorAccountsTour,
    editAccountsTour,
    featureAccessTour,
    tenantAdminsTour,
    tenantLegalTour,
} from './tenantAdminTours';

const WithGerman = ({ children }: { children: ReactNode }) => {
    useEffect(() => {
        const previous = i18n.language;
        i18n.changeLanguage('de');
        return () => {
            i18n.changeLanguage(previous);
        };
    }, []);
    return children;
};

const noop = () => {};

/**
 * Every step of one Träger walkthrough as the tooltip renders it, in tour
 * order, so its copy is reviewable at once. Click steps show the hint instead
 * of "Weiter"; steps with an example show its button. Positioning against the
 * real pages is checked on Dev (screenshots in the PR).
 */
const StepGallery = ({ tour }: { tour: TourDefinition }) => {
    const { steps } = tour;
    return (
        <WithGerman>
            <ol style={{ display: 'grid', gap: 24, padding: 0, margin: 0, listStyle: 'none', maxWidth: 420 }}>
                {steps.map((step, index) => (
                    <li key={step.id} data-step-id={step.id}>
                        <ProductTourTooltip
                            {...({
                                index,
                                size: steps.length,
                                isLastStep: index === steps.length - 1,
                                continuous: true,
                                step: {
                                    title: step.titleKey,
                                    content: step.contentKey,
                                    data: { advanceOn: step.advanceOn, hideBack: step.hideBack, preview: step.preview },
                                },
                                backProps: { onClick: noop },
                                closeProps: { onClick: noop },
                                primaryProps: { onClick: noop },
                                skipProps: { onClick: noop },
                                tooltipProps: {},
                                controls: { next: noop, prev: noop, skip: noop, close: noop },
                            } as unknown as ComponentProps<typeof ProductTourTooltip>)}
                        />
                    </li>
                ))}
            </ol>
        </WithGerman>
    );
};

const meta = {
    title: 'Molecules/ProductTour/TenantAdminTours',
    component: StepGallery,
    parameters: {
        layout: 'padded',
        docs: {
            description: {
                component:
                    'The eight Träger-admin walkthroughs (accounts, invitations, legal texts, appearance, feature access, go-live). Watch steps keep the page inert; click steps only open navigation or an editor; examples use mock data and save nothing.',
            },
        },
    },
    args: { tour: tenantAdminsTour },
} satisfies Meta<typeof StepGallery>;

export default meta;
type Story = StoryObj<typeof meta>;

const expectAllSteps =
    (tour: TourDefinition) =>
    async ({ canvasElement }: { canvasElement: HTMLElement }) => {
        await waitFor(() => {
            expect(canvasElement.querySelectorAll('.productTourTooltip__title')).toHaveLength(tour.steps.length);
        });
    };

const story = (tour: TourDefinition): Story => ({ args: { tour }, play: expectAllSteps(tour) });

export const TenantAdmins = story(tenantAdminsTour);
export const CounsellorAccounts = story(counsellorAccountsTour);
export const EditAccounts = story(editAccountsTour);
export const TenantLegalTexts = story(tenantLegalTour);
export const AgencyLegalTexts = story(agencyLegalTour);
export const Appearance = story(appearanceTour);
export const FeatureAccess = story(featureAccessTour);
export const AgencyGoLive = story(agencyGoLiveTour);

const PreviewGallery = () => {
    const { t } = useTranslation();
    return (
        <WithGerman>
            <div style={{ display: 'grid', gap: 32, maxWidth: 640 }}>
                {TOUR_PREVIEW_IDS.map((id) => (
                    <section key={id} data-preview-id={id}>
                        <h3>{t(tourPreviewKeys(id).titleKey)}</h3>
                        <TourPreviewBody id={id} />
                    </section>
                ))}
            </div>
        </WithGerman>
    );
};

/** All tour examples (mock data) as the dialog body renders them. */
export const Examples: Story = {
    render: () => <PreviewGallery />,
    play: async ({ canvasElement }) => {
        await waitFor(() => {
            expect(canvasElement.querySelectorAll('[data-preview-id]')).toHaveLength(TOUR_PREVIEW_IDS.length);
        });
    },
};
