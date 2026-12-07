/** Nearest ancestor that scrolls vertically (the admin page body, a dialog body). */
const scrollParent = (element: HTMLElement): HTMLElement | null => {
    for (let node = element.parentElement; node; node = node.parentElement) {
        const { overflowY } = window.getComputedStyle(node);
        if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
            return node;
        }
    }
    return null;
};

/**
 * The admin shell is a fixed-viewport layout: only inner containers scroll. A
 * focus jump (e.g. opening an editor) can still scroll the window and shift
 * the whole shell; put it back before a step is shown.
 */
export const resetWindowScroll = () => {
    if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
    }
};

/** Space at the top of a scroll container that sticky headers may cover. */
const STICKY_HEADER_ROOM = 96;

/**
 * Brings a step target into view inside its own scroll container. The admin
 * shell is a fixed-viewport layout, so the window itself must never scroll
 * (Joyride's own scrolling is off); only the container moves, and a window
 * that was scrolled by something else is put back.
 */
export const revealTarget = (selector: string) => {
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) {
        return;
    }
    const container = scrollParent(target);
    if (container) {
        const box = target.getBoundingClientRect();
        const frame = container.getBoundingClientRect();
        // Sticky headers (tab bars, table heads) cover the top of a container.
        const outside = box.top < frame.top + STICKY_HEADER_ROOM || box.bottom > frame.bottom;
        if (outside) {
            const centered = box.top - frame.top - (frame.height - Math.min(box.height, frame.height)) / 2;
            container.scrollTop += centered;
        }
    }
    resetWindowScroll();
};

export interface WaitForTargetOptions {
    timeoutMs: number;
    pollMs?: number;
    visible?: boolean;
}

const isDisplayed = (target: Element): boolean => {
    for (let ancestor: Element | null = target; ancestor; ancestor = ancestor.parentElement) {
        const { display, visibility } = window.getComputedStyle(ancestor);
        if (display === 'none' || visibility === 'hidden') return false;
    }
    return true;
};

/**
 * Waits until a selector matches an element or the bounded timeout elapses.
 * Resolves `true` when found, `false` on timeout — it never rejects, so a
 * missing tour target can be skipped without trapping the user in an overlay.
 */
export const waitForTarget = (
    selector: string,
    { timeoutMs, pollMs = 50, visible = false }: WaitForTargetOptions,
): Promise<boolean> =>
    new Promise((resolve) => {
        const deadline = Date.now() + timeoutMs;
        const check = () => {
            let target: Element | null;
            try {
                target = document.querySelector(selector);
            } catch {
                // An invalid selector can never match: keep the never-reject
                // contract and let the caller skip the step safely.
                resolve(false);
                return;
            }
            if (target && (!visible || isDisplayed(target))) {
                resolve(true);
            } else if (Date.now() >= deadline) {
                resolve(false);
            } else {
                setTimeout(check, pollMs);
            }
        };
        check();
    });

const CONTROL = 'button, [role="button"], input, select, a[href]';

/**
 * True when a click step's control cannot be used right now, e.g. "Neu" at
 * the licence limit. The step then falls back to "Weiter" so the tour never
 * strands the admin.
 */
export const isTargetDisabled = (selector: string): boolean => {
    const target = document.querySelector(selector);
    if (!target) {
        return false;
    }
    const control = target.matches(CONTROL) ? target : target.querySelector(CONTROL);
    if (!control) {
        return false;
    }
    return control.matches(':disabled') || control.closest('[aria-disabled="true"]') !== null;
};

/**
 * Resolves once the target has stopped moving (two equal frames in a row) or
 * after `timeoutMs`. A tile that is still opening would otherwise be measured
 * mid-animation, and the control the next step points at stays below the fold.
 */
export const waitForStableTarget = (selector: string, timeoutMs = 600): Promise<void> =>
    new Promise((resolve) => {
        const started = performance.now();
        let last = '';
        let still = 0;
        const tick = () => {
            const box = document.querySelector(selector)?.getBoundingClientRect();
            const key = box ? `${Math.round(box.top)}:${Math.round(box.height)}` : '';
            still = key === last ? still + 1 : 0;
            last = key;
            if (still >= 2 || performance.now() - started > timeoutMs) {
                resolve();
                return;
            }
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
