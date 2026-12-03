import { RefObject, useEffect, useState } from 'react';

/** MUI's InputBase runs these keyframes on `:-webkit-autofill` and when it ends. */
const AUTOFILL_START = 'mui-auto-fill';
const AUTOFILL_CANCEL = 'mui-auto-fill-cancel';

/**
 * Which inputs (by their `autocomplete` token) the browser has autofilled.
 *
 * A-W1: Chrome fills saved credentials on page load but hides the values from
 * scripts until the user interacts with the page, and fires no input event. The
 * form state therefore sees empty fields. The autofill animation is the one signal
 * a page gets, so we listen for it on the form's container (native listener: the
 * event bubbles from the input, and React's synthetic animation events depend on
 * vendor-prefix detection).
 */
export const useBrowserAutofill = (containerRef: RefObject<HTMLElement | null>) => {
    const [autofilled, setAutofilled] = useState<Record<string, boolean>>({});

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return undefined;

        const onAnimationStart = (event: Event) => {
            const { animationName } = event as AnimationEvent;
            if (animationName !== AUTOFILL_START && animationName !== AUTOFILL_CANCEL) return;
            const token = (event.target as HTMLElement | null)?.getAttribute?.('autocomplete');
            if (!token) return;
            const isFilled = animationName === AUTOFILL_START;
            setAutofilled((current) => (current[token] === isFilled ? current : { ...current, [token]: isFilled }));
        };

        container.addEventListener('animationstart', onAnimationStart);
        return () => container.removeEventListener('animationstart', onAnimationStart);
    }, [containerRef]);

    return autofilled;
};

/**
 * Reads the input's DOM value for each `autocomplete` token. By the time the user
 * clicks "Sign in" the browser has released the autofilled values, but the form
 * store still holds nothing, because no input event ever reached it.
 */
export const readInputValuesByAutocomplete = (container: HTMLElement | null, tokens: string[]) =>
    Object.fromEntries(
        tokens.map((token) => [
            token,
            container?.querySelector<HTMLInputElement>(`input[autocomplete="${token}"]`)?.value ?? '',
        ]),
    );
