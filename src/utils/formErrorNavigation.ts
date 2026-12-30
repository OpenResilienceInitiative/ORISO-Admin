/**
 * Jump-to-the-first-error for antd forms (#594.6).
 *
 * `form.scrollToField(name, { block: 'center' })` looks the control up with
 * `document.getElementById(<fieldId>)`. Our fields render a MUI `TextField`
 * through `MuiFormField`, which used to swallow the `id` antd injects — so the
 * lookup found nothing and the promised jump was a silent no-op. Doing the
 * lookup here keeps the behaviour honest and testable, and additionally moves
 * KEYBOARD focus, which `scrollToField` never does: a user who pressed submit
 * lands in the field that is missing, not merely near it.
 */

export type FieldNamePath = (string | number)[];

export interface InvalidField {
    name: FieldNamePath;
    errors?: string[];
}

/** The element id antd derives from a field name (see antd `form/util#getFieldId`). */
export const fieldElementId = (name: FieldNamePath, formName?: string): string =>
    [formName, ...name].filter((part) => part !== undefined && part !== '').join('_');

const FOCUSABLE = 'input, textarea, select, button, [tabindex]';

/**
 * The field with this id: under `root` if it is there, else anywhere in the document. Two cards can
 * share one form instance, so the card that reports a refused submit need not hold every field.
 */
export const findFieldElement = (id: string, root?: ParentNode | null): HTMLElement | null =>
    root?.querySelector<HTMLElement>(`[id="${id}"]`) ?? document.getElementById(id);

/** Asks whatever hides a field (a language switch) to show it. */
export const REVEAL_FIELD_EVENT = 'oriso:reveal-field';

const bringIntoView = (element: HTMLElement) => {
    element.scrollIntoView?.({ block: 'center' });
    element.focus?.({ preventScroll: true });
};

/**
 * A revealed field is only focusable once it has been rendered visible again. Retries end as soon as
 * the focus leaves `origin`, so that they never take it back from the person.
 */
const focusWhenShown = (element: HTMLElement, origin: Element | null, attempts = 10) =>
    setTimeout(() => {
        const active = document.activeElement;
        if (active !== origin && active !== document.body) return;
        bringIntoView(element);
        if (document.activeElement !== element && attempts > 1) focusWhenShown(element, origin, attempts - 1);
    }, 30);

/**
 * Brings the first invalid field into view and focuses it.
 * Returns false when there is nothing to jump to, so the caller can fall back
 * to its own anchor (e.g. the consent block).
 */
export const focusFirstInvalidField = (
    errorFields: InvalidField[],
    formName?: string,
    root?: ParentNode | null,
): boolean => {
    const first = errorFields?.[0]?.name;
    if (!first || first.length === 0) return false;

    const id = fieldElementId(first, formName);
    const found = findFieldElement(id, root);
    if (!found) return false;

    // Groups (radio buttons, colour picker) carry the id on their wrapper: focus the control inside.
    const element = found.matches(FOCUSABLE) ? found : found.querySelector<HTMLElement>(FOCUSABLE) ?? found;

    const hideable = element.closest('[data-field-language]');
    if (hideable) {
        hideable.dispatchEvent(new CustomEvent(REVEAL_FIELD_EVENT, { bubbles: true }));
    }
    bringIntoView(element);
    if (hideable && document.activeElement !== element) focusWhenShown(element, document.activeElement);
    return true;
};

export default focusFirstInvalidField;
