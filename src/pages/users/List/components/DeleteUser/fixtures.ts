import type { ConsultantDeletionPreview } from '../../../../../types/ConsultantDeletion';

/** Two circles, one with an eligible colleague proposed. For tests and stories. */
export const deletionPreviewFixture = (
    overrides: Partial<ConsultantDeletionPreview> = {},
): ConsultantDeletionPreview => ({
    rule: 'TAKEOVER_PROPOSED',
    circles: [
        {
            id: 11,
            topic: 'Trauergruppe am Montag',
            nextDate: '2026-12-28T17:00:00',
            proposedNewOwnerId: 'anna',
            newOwners: [
                { id: 'anna', firstName: 'Anna', lastName: 'Beispiel' },
                { id: 'ben', firstName: 'Ben', lastName: 'Muster' },
            ],
        },
        {
            id: 12,
            topic: 'Angehörige psychisch Erkrankter',
            nextDate: null,
            proposedNewOwnerId: 'ben',
            newOwners: [{ id: 'ben', firstName: 'Ben', lastName: 'Muster' }],
        },
    ],
    archivedCircles: 0,
    archivedUntil: null,
    ...overrides,
});

/** Nobody in the centre can take the circle over. */
export const nobodyEligible = (preview: ConsultantDeletionPreview): ConsultantDeletionPreview => ({
    ...preview,
    circles: preview.circles.map((circle) => ({ ...circle, proposedNewOwnerId: null, newOwners: [] })),
});
