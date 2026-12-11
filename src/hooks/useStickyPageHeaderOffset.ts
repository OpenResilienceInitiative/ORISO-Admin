import { useEffect, useState, type RefObject } from 'react';

const PAGE_HEADER = '[data-admin-page-header]';

/** The page header of the page section that holds `element`: a direct child of one of its ancestors. */
const findPageHeader = (element: HTMLElement): HTMLElement | null => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        const header = Array.from(parent.children).find(
            (child): child is HTMLElement => child instanceof HTMLElement && child.matches(PAGE_HEADER),
        );
        if (header) return header;
    }
    return null;
};

/**
 * Height in px of the page's own sticky header (the title row with the tabs, `Page.Title` / `PageBack`)
 * above `container`, kept current while it resizes. A table header that sticks to the page scroll uses it
 * as its `top`, so it sits right below the tab bar instead of sliding under it. 0 when the page has no
 * sticky header, as on the phone layout or in a story.
 */
export const useStickyPageHeaderOffset = (container: RefObject<HTMLElement | null>): number => {
    const [offset, setOffset] = useState(0);

    useEffect(() => {
        const element = container.current;
        const header = element ? findPageHeader(element) : null;
        if (!header || typeof ResizeObserver === 'undefined') return undefined;
        const measure = () => setOffset(Math.round(header.getBoundingClientRect().height));
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(header);
        return () => observer.disconnect();
    }, [container]);

    return offset;
};
