import type { TFunction } from 'i18next';
import { snackbar } from '../components/Snackbar';
import { fieldElementId, focusFirstInvalidField, type InvalidField } from './formErrorNavigation';

export interface FailedSubmitOptions {
    /** The form's own element, so that two forms with the same field names do not read each other. */
    root?: ParentNode | null;
    formName?: string;
    /** First line of the notification. */
    messageKey?: string;
    /** Wins over the label found on screen (switches and groups without a `<label for>`). */
    labelFor?: (name: (string | number)[]) => string | undefined;
}

const labelText = (name: (string | number)[], { root, formName }: FailedSubmitOptions) => {
    const id = fieldElementId(name, formName);
    const scope: ParentNode = root ?? document;
    const element = scope.querySelector<HTMLElement>(`[id="${id}"]`);
    const label =
        scope.querySelector(`label[for="${id}"]`)?.textContent ||
        element?.getAttribute('aria-label') ||
        element?.closest('.ant-form-item, fieldset')?.querySelector('label, legend')?.textContent;
    return label?.replace(/\s*\*\s*$/, '').trim();
};

/** The visible labels of the invalid fields, each once, in form order. */
export const invalidFieldLabels = (errorFields: InvalidField[] = [], options: FailedSubmitOptions = {}): string[] => [
    ...new Set(
        errorFields
            .filter((field) => field?.errors?.length)
            .map((field) => options.labelFor?.(field.name) || labelText(field.name, options))
            .filter(Boolean) as string[],
    ),
];

/**
 * What every form does when antd refuses a submit: say which fields are missing and put the
 * keyboard on the first one. Without it the only sign is a red outline, often outside the view.
 */
export const reportFailedSubmit = (
    errorFields: InvalidField[] | undefined,
    t: TFunction,
    options: FailedSubmitOptions = {},
) => {
    const fields = errorFields ?? [];
    const labels = invalidFieldLabels(fields, options);
    snackbar.error({
        message: String(t(options.messageKey ?? 'form.errors.notSaved')),
        description: labels.join(', ') || String(t('form.errors.required')),
    });
    focusFirstInvalidField(fields, options.formName, options.root);
};
