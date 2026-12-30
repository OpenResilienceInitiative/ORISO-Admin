import { useEffect, useState, type RefObject } from 'react';

const PAGE_HEADER = '[data-admin-page-header]';

/** The page header of the page section that holds `element`: a direct child of one of its ancestors. */
export const findPageHeader = (element: HTMLElement): HTMLElement | null => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        const header = Array.from(parent.children).find(
            (child): child is HTMLElement => child instanceof HTMLElement && child.matches(PAGE_HEADER),
        );
        if (header) return header;
    }
    return null;
};

const ancestorsOf = (element: HTMLElement): HTMLElement[] => {
    const ancestors: HTMLElement[] = [];
    for (let parent = element.parentElement; parent; parent = parent.parentElement) ancestors.push(parent);
    return ancestors;
};

/**
 * Height in px of the page's own sticky header (the title row with the tabs, `Page.Title` / `PageBack`)
 * above `container`, kept current while it resizes. A table header that sticks to the page scroll uses it
 * as its `top`, so it sits right below the tab bar instead of sliding under it. 0 when the page has no
 * sticky header, as on the phone layout or in a story.
 *
 * The header can mount or unmount after the list (the Logs page shows its tab bar only at desktop width),
 * so the direct children of every ancestor are watched and the header is looked up again on a change.
 */
export const useStickyPageHeaderOffset = (container: RefObject<HTMLElement | null>): number => {
    const [offset, setOffset] = useState(0);

    useEffect(() => {
        const element = container.current;
        if (!element || typeof ResizeObserver === 'undefined') return undefined;

        let header: HTMLElement | null = null;
        const sizeObserver = new ResizeObserver(() => {
            if (header) setOffset(Math.round(header.getBoundingClientRect().height));
        });
        const attach = () => {
            const next = findPageHeader(element);
            if (next === header) return;
            if (header) sizeObserver.unobserve(header);
            header = next;
            if (header) {
                sizeObserver.observe(header);
                setOffset(Math.round(header.getBoundingClientRect().height));
            } else {
                setOffset(0);
            }
        };
        attach();

        const mountObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(attach);
        ancestorsOf(element).forEach((ancestor) => mountObserver?.observe(ancestor, { childList: true }));

        return () => {
            mountObserver?.disconnect();
            sizeObserver.disconnect();
        };
    }, [container]);

    return offset;
};
