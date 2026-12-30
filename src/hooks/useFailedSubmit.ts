import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { reportFailedSubmit, type FailedSubmitOptions } from '../utils/failedSubmitFeedback';
import type { InvalidField } from '../utils/formErrorNavigation';

/** `onFinishFailed` for every form: names the invalid fields and focuses the first one. */
export const useFailedSubmit = ({ formName, messageKey }: Omit<FailedSubmitOptions, 'root' | 'labelFor'> = {}) => {
    const { t } = useTranslation();
    return useCallback(
        ({ errorFields }: { errorFields?: InvalidField[] }) =>
            reportFailedSubmit(errorFields, t, { formName, messageKey }),
        [t, formName, messageKey],
    );
};
