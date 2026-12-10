/**
 * Elements inside `boundary` that stick out past its right edge without an ancestor that clips or
 * scrolls them on purpose (a table scroller, a chip rail). At 200 % text (ORISO-Admin#1742) these are
 * what made the page scroll sideways on a phone. Returns the innermost offenders as short labels, so a
 * failing play function names the element instead of only a width.
 */
export const horizontalOverflow = (boundary: Element, tolerance = 1): string[] => {
    const limit = boundary.getBoundingClientRect().right + tolerance;
    const clippedByAncestor = (element: Element) => {
        for (let node = element.parentElement; node && node !== boundary; node = node.parentElement) {
            if (getComputedStyle(node).overflowX !== 'visible') return true;
        }
        return false;
    };
    const sticking = [...boundary.querySelectorAll('*')].filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.right > limit && !clippedByAncestor(element);
    });
    const boxes = sticking
        .filter((element) => !sticking.some((other) => other !== element && element.contains(other)))
        .map((element) => {
            const text = (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
            return `${element.tagName.toLowerCase()} "${text}" right=${Math.round(
                element.getBoundingClientRect().right,
            )}`;
        });
    // A word longer than its box ("Auftragsverarbeitungsvertrag" at 200 %) runs out of an element that
    // itself fits, so the boxes alone miss it: measure the text too.
    const texts: Text[] = [];
    const walker = document.createTreeWalker(boundary, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
    const words = texts
        .filter((node) => {
            const parent = node.parentElement;
            return (
                parent &&
                !sticking.includes(parent) &&
                (node.textContent ?? '').trim() &&
                getComputedStyle(parent).overflowX === 'visible' &&
                !clippedByAncestor(parent)
            );
        })
        .map((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return { node, right: Math.max(...[...range.getClientRects()].map((rect) => rect.right)) };
        })
        .filter(({ right }) => right > limit)
        .map(({ node, right }) => `text "${(node.textContent ?? '').trim().slice(0, 30)}" right=${Math.round(right)}`);
    return [...boxes, ...words];
};
