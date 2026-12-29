import type { ConsultantDeletionPreview, OwnedCircle } from '../../../../../types/ConsultantDeletion';

/** Two circles, each with an eligible colleague proposed. For tests and stories. */
export const deletionPreviewFixture = (
    overrides: Partial<ConsultantDeletionPreview> = {},
): ConsultantDeletionPreview => ({
    rule: 'TAKEOVER_PROPOSED',
    circles: [
        {
            id: 11,
            kind: 'CIRCLE',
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
            kind: 'CIRCLE',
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

/** An internal group chat: it has no dates, and Ben already takes part in it. */
export const teamChatFixture: OwnedCircle = {
    id: 13,
    kind: 'TEAM_CHAT',
    topic: 'Austausch Schuldnerberatung',
    nextDate: null,
    proposedNewOwnerId: 'ben',
    newOwners: [{ id: 'ben', firstName: 'Ben', lastName: 'Muster' }],
};

/** Nobody in the centre can take the circle over. */
export const nobodyEligible = (preview: ConsultantDeletionPreview): ConsultantDeletionPreview => ({
    ...preview,
    circles: preview.circles.map((circle) => ({ ...circle, proposedNewOwnerId: null, newOwners: [] })),
});
