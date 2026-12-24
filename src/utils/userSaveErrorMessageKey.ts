import { X_REASON } from '../api/fetchData';

/**
 * Maps the `X-Reason` header UserService returns on a failed consultant/admin save onto the i18n
 * key that names the failure.
 *
 * Extracted from the user add/edit page so the mapping can be asserted directly. Inlined in a
 * 600-line component it could only be reached by rendering the whole page behind a dozen mocks,
 * which in practice meant it was covered by a test that searched the source for string literals -
 * and that passes just as happily when the branch is unreachable.
 *
 * Returns `null` for a reason with no dedicated copy, which is the caller's signal to fall back to
 * the generic message derived from the response body.
 */
export const resolveUserSaveErrorMessageKey = (
    reason: string | null | undefined,
    { canReassignExistingEmail }: { canReassignExistingEmail: boolean },
): string | null => {
    switch (reason) {
        case X_REASON.EMAIL_NOT_AVAILABLE:
            // An operator allowed to delete consultants can clear the clash themselves; everyone
            // else has to be pointed at an admin, so the two cases read differently.
            return `${canReassignExistingEmail ? '' : 'notAllowed.'}message.error.${X_REASON.EMAIL_NOT_AVAILABLE}`;
        case X_REASON.USERNAME_NOT_AVAILABLE:
        case X_REASON.USERNAME_IN_DELETION:
        case X_REASON.NUMBER_OF_LICENSES_EXCEEDED:
        case X_REASON.TENANT_LICENSING_NOT_CONFIGURED:
        case X_REASON.PASSWORD_NOT_VALID:
        case X_REASON.EMAIL_NOT_VALID:
        case X_REASON.USERNAME_NOT_VALID:
        case X_REASON.MISSING_ABSENCE_MESSAGE_FOR_ABSENT_USER:
            return `message.error.${reason}`;
        // The subdomain refusals reuse the form's own copy.
        case X_REASON.SUBDOMAIN_NOT_UNIQUE:
            return 'tenants.message.subdomainInUse';
        case X_REASON.SUBDOMAIN_INVALID:
            return 'tenants.add.form.subdomain.invalid';
        default:
            return null;
    }
};

export type ServerErrorField = 'username' | 'email' | 'password' | 'absenceMessage' | 'subdomain';

export interface ServerFieldError {
    field: ServerErrorField;
    messageKey: string;
}

const FIELD_BY_REASON: Partial<Record<string, ServerErrorField>> = {
    [X_REASON.EMAIL_NOT_AVAILABLE]: 'email',
    [X_REASON.EMAIL_NOT_VALID]: 'email',
    [X_REASON.USERNAME_NOT_AVAILABLE]: 'username',
    [X_REASON.USERNAME_IN_DELETION]: 'username',
    [X_REASON.USERNAME_NOT_VALID]: 'username',
    [X_REASON.PASSWORD_NOT_VALID]: 'password',
    [X_REASON.MISSING_ABSENCE_MESSAGE_FOR_ABSENT_USER]: 'absenceMessage',
    [X_REASON.SUBDOMAIN_NOT_UNIQUE]: 'subdomain',
    [X_REASON.SUBDOMAIN_INVALID]: 'subdomain',
};

/** Which field a refusal is about, and the copy to show on it; `null` when it names no field. */
export const resolveUserSaveFieldError = (
    reason: string | null | undefined,
    options: { canReassignExistingEmail: boolean },
): ServerFieldError | null => {
    const field = reason ? FIELD_BY_REASON[reason] : undefined;
    const messageKey = field ? resolveUserSaveErrorMessageKey(reason, options) : null;
    return field && messageKey ? { field, messageKey } : null;
};
