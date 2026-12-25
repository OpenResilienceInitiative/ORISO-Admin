import type { TFunction } from 'i18next';
import { snackbar } from '../components/Snackbar';
import { fieldElementId, findFieldElement, focusFirstInvalidField, type InvalidField } from './formErrorNavigation';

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
    const element = findFieldElement(id, root);
    if (!element) return undefined;
    const scope: ParentNode = root?.contains(element) ? root : document;
    const label =
        scope.querySelector(`label[for="${id}"]`)?.textContent ||
        element.getAttribute('aria-label') ||
        document.getElementById(element.getAttribute('aria-labelledby') ?? '')?.textContent ||
        element.closest('.ant-form-item, fieldset')?.querySelector('label, legend')?.textContent;
    // Without the required mark, or the colon of a group heading.
    const text = label?.replace(/\s*[*:]\s*$/, '').trim();
    // One field per language carries the same label: say which language is meant.
    const language = element.closest('[data-field-language]')?.getAttribute('data-field-language');
    return text && language ? `${text} (${language})` : text;
};

/** The visible labels of the invalid fields, each once, in form order. */
export const invalidFieldLabels = (errorFields: InvalidField[] = [], options: FailedSubmitOptions = {}): string[] => [
    ...new Set(
        errorFields.flatMap((field) => {
            if (!field?.errors?.length) return [];
            const label = options.labelFor?.(field.name) || labelText(field.name, options);
            return label ? [label] : [];
        }),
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
