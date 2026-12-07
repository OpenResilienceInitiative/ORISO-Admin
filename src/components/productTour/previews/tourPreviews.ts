import type { TourPreviewId } from '../types';

/**
 * What the tooltip's example button says and what the dialog is titled, per
 * example. Copy lives in the Admin locales under `productTour.preview.<id>`.
 */
export const tourPreviewKeys = (id: TourPreviewId) => ({
    buttonKey: `productTour.preview.${id}.button`,
    titleKey: `productTour.preview.${id}.title`,
    descriptionKey: `productTour.preview.${id}.description`,
});

export const TOUR_PREVIEW_IDS: TourPreviewId[] = [
    'tenant-admin-create-practice',
    'tenant-admin-invite-practice',
    'tenant-admin-invite-mail',
    'counsellor-invite-mail',
    'dpa-signature-practice',
    'legal-template-compare',
    'legal-imprint-sample',
    'legal-privacy-sample',
    'legal-versions',
    'legal-translation',
    'legal-ladder',
    'feature-ladder',
    'journey-practice',
    'feature-access-mail-practice',
    'feature-access-live-chat-practice',
    'agency-go-live',
    'legal-send-audience',
    'account-delete',
];
