import type { StaffCircleRule } from './DeletionSettings';

/**
 * Delete a counsellor at once (ORISO-Frontend#2974). Contract:
 * `GET/POST ${userServiceURL}/service/useradmin/consultants/{id}/deletion`.
 */
export interface CircleOwnerCandidate {
    id: string;
    firstName: string;
    lastName: string;
}

export interface OwnedCircle {
    id: number;
    topic: string;
    /** Start of the next date, UTC without a zone; null when the circle has none. */
    nextDate: string | null;
    proposedNewOwnerId: string | null;
    /** Active counsellors of the circle's counselling centres. */
    newOwners: CircleOwnerCandidate[];
}

export interface ConsultantDeletionPreview {
    rule: StaffCircleRule;
    circles: OwnedCircle[];
    /** Circles the person archived before; the locked account stays until the last of them is deleted. */
    archivedCircles: number;
    archivedUntil: string | null;
}

export type CircleDecision =
    | { circleId: number; action: 'TAKE_OVER'; newOwnerId: string }
    | { circleId: number; action: 'DELETE' };

export interface ConsultantDeletionRequest {
    forceDeleteSessions: boolean;
    /** The rule the dialog showed; the UserService refuses with 409 when the setting changed since. */
    rule: StaffCircleRule;
    /** One entry for each circle of the preview; the UserService refuses an outdated list with 409. */
    circles: CircleDecision[];
}
