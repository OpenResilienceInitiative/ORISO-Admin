import type { TFunction } from 'i18next';
import { isFieldMounted } from '../api/agency/agencyValidationError';
import { reportFailedSubmit, type FailedSubmitOptions } from './failedSubmitFeedback';

type ServerErrorForm = Parameters<typeof isFieldMounted>[0] & {
    setFields: (fields: { name: string; errors: string[] }[]) => void;
};

/**
 * Puts a server refusal on its field, keeping everything typed, and moves the person there.
 * Returns `false` when the form does not render that field, so the caller can say it elsewhere.
 */
export const showServerFieldError = (
    form: ServerErrorForm,
    name: string,
    message: string,
    t: TFunction,
    options?: FailedSubmitOptions,
): boolean => {
    if (!isFieldMounted(form, name)) return false;
    form.setFields([{ name, errors: [message] }]);
    reportFailedSubmit([{ name: [name], errors: [message] }], t, options);
    return true;
};
