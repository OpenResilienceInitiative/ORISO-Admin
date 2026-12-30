import { FETCH_ERRORS } from './fetchData';
import { resolveUserSaveFieldError } from '../utils/userSaveErrorMessageKey';

/** A public registration refused because of one value the person entered; the link stays usable. */
export class OnboardingFieldError extends Error {
    constructor(readonly reason: string) {
        super(reason);
    }
}

/**
 * Reads it off the `X-Reason` header. Checked before the status mapping: a taken username or
 * e-mail answers 409, which would otherwise read as a used link.
 */
export const toOnboardingFieldError = (response: Response): OnboardingFieldError | null => {
    const reason = response.headers.get(FETCH_ERRORS.X_REASON);
    return reason && resolveUserSaveFieldError(reason, { canReassignExistingEmail: true })
        ? new OnboardingFieldError(reason)
        : null;
};
