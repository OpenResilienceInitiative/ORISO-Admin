/**
 * Hand-over from the search to the page it opens: "scroll to this tile and
 * highlight it". It travels in the URL hash (`#tile=<Card titleKey>`), so a
 * result works as a link too (reload, new tab) and no page needs to know about
 * the search. Cards carry `data-search-tile="<titleKey>"` (see `Card`).
 */
// The glow belongs to revealTile, so every caller (search, Funktionszugriff overview) gets it.
import { findPageHeader } from '../../hooks/useStickyPageHeaderOffset';
import './tileHighlight.module.scss';

const PREFIX = '#tile=';

/** Whether the person asked the system for less motion: reveal tiles without a smooth scroll then. */
export const prefersReducedMotion = (): boolean =>
    globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export const withTileTarget = (to: string, tileKey?: string): string =>
    tileKey ? `${to.split('#')[0]}${PREFIX}${encodeURIComponent(tileKey)}` : to;

export const readTileTarget = (hash: string): string | null => {
    if (!hash.startsWith(PREFIX)) {
        return null;
    }

    try {
        return decodeURIComponent(hash.slice(PREFIX.length));
    } catch {
        // A hand-edited or cut-off link ("#tile=%"): no tile, and no error in the layout.
        return null;
    }
};

/**
 * The key comes from the URL, so it is compared as text instead of being built into a selector:
 * a quote, a backslash or a line break in it would make `querySelector` throw.
 */
export const findTile = (root: ParentNode, tileKey: string): HTMLElement | null =>
    Array.from(root.querySelectorAll<HTMLElement>('[data-search-tile]')).find(
        (element) => element.dataset.searchTile === tileKey,
    ) ?? null;

export const HIGHLIGHT_ATTRIBUTE = 'data-search-highlight';
// Keep in step with the 2.6s glow in tileHighlight.module.scss: the mark stays as long as the animation runs.
const HIGHLIGHT_MS = 2600;

/**
 * A target inside a folded tile or section sits in a `hidden` body; scrolling
 * to it does nothing. Opens every folded ancestor through its own toggle
 * (`aria-controls` = the body's id, `aria-expanded="false"`), outermost first,
 * so the page's own state stays in charge of what is open.
 */
export const openFoldedAncestors = (element: HTMLElement, root: ParentNode = document): void => {
    const foldedBodies: HTMLElement[] = [];

    for (let node = element.parentElement; node; node = node.parentElement) {
        if (node.hidden && node.id) {
            foldedBodies.unshift(node);
        }
    }

    const toggles = Array.from(root.querySelectorAll<HTMLElement>('[aria-controls][aria-expanded="false"]'));

    foldedBodies.forEach((body) => {
        toggles.find((toggle) => toggle.getAttribute('aria-controls') === body.id)?.click();
    });
};

/**
 * Where the keyboard lands on a revealed tile: its own header toggle when it has one (it carries the
 * tile's name and Tab continues into the tile from there), otherwise the tile itself.
 */
const focusTile = (element: HTMLElement): void => {
    const header = element.querySelector<HTMLElement>('button[aria-expanded][aria-controls]');

    if (!header && !element.hasAttribute('tabindex')) {
        element.setAttribute('tabindex', '-1');
    }

    // The scroll is revealTile's; focusing must not jump there ahead of a smooth scroll.
    (header ?? element).focus({ preventScroll: true });
};

/** The height a tile has to fit into: its scroll area, which on desktop is shorter than the window. */
const visibleHeight = (element: HTMLElement): number => {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(window.getComputedStyle(node).overflowY) && node.clientHeight > 0) {
            return node.clientHeight;
        }
    }

    return window.innerHeight;
};

/** Room between the page header and a tile aligned below it, so the highlight ring is not cut off. */
const TOP_GAP_PX = 8;

/**
 * A tile that fits is centred. A taller one (a whole conversation type) would be centred on its middle
 * with its name far above the screen, so it starts right below the sticky page header instead.
 */
const scrollToTile = (element: HTMLElement, root: ParentNode, behavior: ScrollBehavior): void => {
    // The header of the tile's own page; the first in the document only when the tile is not inside one.
    const header = findPageHeader(element) ?? root.querySelector<HTMLElement>('[data-admin-page-header]');
    const offset = (header?.getBoundingClientRect().height ?? 0) + TOP_GAP_PX;
    const fits = element.getBoundingClientRect().height <= visibleHeight(element) - 2 * offset;

    element.style.setProperty('scroll-margin-top', fits ? '' : `${offset}px`);
    element.scrollIntoView({ block: fits ? 'center' : 'start', behavior });
};

/**
 * Scrolls the tile into view and marks it for a moment. The page may still be
 * loading (lazy route, data), so this waits for the tile for up to `timeoutMs`.
 * With `focus` the keyboard moves to the tile too: for a jump within the page, where
 * the focus would otherwise stay on the control that was chosen.
 * Returns a cancel function.
 */
export const revealTile = (
    tileKey: string,
    {
        root = document,
        timeoutMs = 5000,
        reducedMotion = false,
        focus = false,
    }: { root?: Document; timeoutMs?: number; reducedMotion?: boolean; focus?: boolean } = {},
): (() => void) => {
    let done = false;
    let clearTimer: number | undefined;
    let observer: MutationObserver | undefined;
    let giveUp: number | undefined;
    let frame: number | undefined;

    const finish = () => {
        done = true;
        observer?.disconnect();
        window.clearTimeout(giveUp);
    };

    const reveal = (element: HTMLElement) => {
        finish();
        openFoldedAncestors(element, root);

        const moveThere = () => {
            scrollToTile(element, root, reducedMotion ? 'auto' : 'smooth');

            if (focus) {
                focusTile(element);
            }
        };

        // React shows an opened section only after this task; a hidden tile cannot be measured or scrolled to.
        if (element.closest('[hidden]')) {
            frame = window.requestAnimationFrame(moveThere);
        } else {
            moveThere();
        }

        element.setAttribute(HIGHLIGHT_ATTRIBUTE, 'true');
        clearTimer = window.setTimeout(() => element.removeAttribute(HIGHLIGHT_ATTRIBUTE), HIGHLIGHT_MS);
    };

    const existing = findTile(root, tileKey);

    if (existing) {
        reveal(existing);
    } else {
        observer = new MutationObserver(() => {
            const found = findTile(root, tileKey);

            if (found && !done) {
                reveal(found);
            }
        });
        observer.observe(root.body, { childList: true, subtree: true });
        giveUp = window.setTimeout(finish, timeoutMs);
    }

    return () => {
        finish();
        window.clearTimeout(clearTimer);

        if (frame !== undefined) {
            window.cancelAnimationFrame(frame);
        }

        findTile(root, tileKey)?.removeAttribute(HIGHLIGHT_ATTRIBUTE);
    };
};
