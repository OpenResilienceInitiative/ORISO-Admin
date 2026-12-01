/**
 * Every visible label and icon in a story must read against what is really behind it: text 4.5:1
 * (3:1 when large, WCAG 1.4.3), icons 3:1 (WCAG 1.4.11). Ported from the ORISO Frontend
 * (ORISO-Frontend#2618, `src/components/call/__storybook__/legibleText.ts`). The static stylelint
 * rules guard the tokens; this measures the rendered page, so a hard-coded colour, an antd/MUI
 * theme colour or a token that is wrong for one scheme is caught too.
 */
export type Rgba = [number, number, number, number];

export const parseColour = (value: string): Rgba | null => {
    const rgb = /rgba?\(([^)]+)\)/.exec(value);
    if (rgb) {
        const [r, g, b, a = '1'] = rgb[1].split(/[\s,/]+/).filter(Boolean);
        return [+r, +g, +b, a.endsWith('%') ? parseFloat(a) / 100 : +a];
    }
    const srgb = /color\(srgb ([^)]+)\)/.exec(value);
    if (srgb) {
        const [r, g, b, a = '1'] = srgb[1].split(/[\s/]+/).filter(Boolean);
        return [+r * 255, +g * 255, +b * 255, +a];
    }
    return null;
};

const over = (top: Rgba, under: Rgba): Rgba => {
    const a = top[3];
    return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1];
};

/** The opacity an element is really drawn with, through its ancestors. */
export const drawnOpacity = (element: Element) => {
    let opacity = 1;
    for (let node: Element | null = element; node; node = node.parentElement)
        opacity *= +getComputedStyle(node).opacity;
    return opacity;
};

/** A colour as `element` really draws it: CSS opacity (its own and its ancestors') fades it like alpha. */
const drawn = (colour: Rgba, element: Element): Rgba => [
    colour[0],
    colour[1],
    colour[2],
    colour[3] * drawnOpacity(element),
];

/** The page colour behind an element: its background layers, faded by their opacity and composited. */
const backdrop = (element: Element): Rgba => {
    const layers: Rgba[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
        const fill = parseColour(getComputedStyle(node).backgroundColor);
        if (fill && fill[3] > 0) {
            const layer = drawn(fill, node);
            layers.push(layer);
            if (layer[3] >= 1) break;
        }
    }
    return layers.reduceRight<Rgba>((under, layer) => over(layer, under), [255, 255, 255, 1]);
};

const luminance = ([r, g, b]: Rgba) => {
    const channel = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

export const contrast = (a: Rgba, b: Rgba) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

/**
 * Inactive controls: WCAG 1.4.3 / 1.4.11 exempt them. Opacity alone is no exemption: faded visible text is
 * measured, with its opacity composited into the colours (see {@link drawn}).
 */
const inactive = (element: Element) =>
    drawnOpacity(element) === 0 || Boolean(element.closest('.Mui-disabled, [aria-disabled="true"], :disabled'));

const shown = (element: Element) => {
    const rect = element.getBoundingClientRect();
    return Boolean(rect.width && rect.height) && getComputedStyle(element).visibility !== 'hidden';
};

const readInk = (value: string): Rgba => {
    const ink = parseColour(value);
    // An unknown colour format must not pass silently.
    if (!ink) throw new Error(`legibleText: cannot read colour "${value}"`);
    return ink;
};

export interface IllegibleLabel {
    text: string;
    ratio: number;
    ink: string;
}

/** Labels under `root` that miss their contrast minimum. */
export const illegibleLabels = (root: Element): IllegibleLabel[] => {
    const found: IllegibleLabel[] = [];
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const measure = (text: Node) => {
        const label = text.textContent?.trim();
        const element = text.parentElement;
        if (!label || !element || element.closest('style, script, [aria-hidden="true"]')) return;
        if (!shown(element) || inactive(element)) return;
        const style = getComputedStyle(element);
        const ink = drawn(readInk(style.color), element);
        const back = backdrop(element);
        const ratio = contrast(over(ink, back), back);
        const size = parseFloat(style.fontSize);
        const large = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700);
        if (ratio < (large ? 3 : 4.5)) found.push({ text: label, ratio: +ratio.toFixed(2), ink: style.color });
    };
    for (let text = walker.nextNode(); text; text = walker.nextNode()) measure(text);
    return found;
};

/**
 * Icons under `root` (inline SVG drawn in `currentColor` or an explicit fill) that miss 3:1 against
 * what is behind them. `name` is the nearest accessible label, so a report says which icon it was.
 */
export const illegibleIcons = (root: Element): IllegibleLabel[] => {
    const found: IllegibleLabel[] = [];
    root.querySelectorAll('svg').forEach((svg) => {
        if (svg.parentElement?.closest('svg')) return;
        if (!shown(svg) || inactive(svg)) return;
        const style = getComputedStyle(svg);
        const { fill } = style;
        // `none` = a stroke icon; an url(#gradient) or pattern is a picture, not an icon.
        const paint = fill && fill !== 'none' && !fill.startsWith('url(') ? fill : style.color;
        const ink = drawn(readInk(paint), svg);
        if (ink[3] === 0) return;
        const back = backdrop(svg);
        const ratio = contrast(over(ink, back), back);
        if (ratio >= 3) return;
        const owner = svg.closest('[aria-label], a, button, label, [role]');
        const name = owner?.getAttribute('aria-label') ?? owner?.textContent?.trim() ?? svg.outerHTML.slice(0, 60);
        found.push({ text: `icon: ${name}`, ratio: +ratio.toFixed(2), ink: paint });
    });
    return found;
};

/** Labels and icons together, for a single `toEqual([])` in a play function. */
export const illegibleInk = (root: Element): IllegibleLabel[] => [...illegibleLabels(root), ...illegibleIcons(root)];

/**
 * A badge, chip or pill against what is behind it (WCAG 1.4.11, 3:1 for a meaningful indicator):
 * the element's own background versus its parent's composited backdrop.
 */
export const fillContrast = (element: Element): number => {
    const fill = parseColour(getComputedStyle(element).backgroundColor);
    if (!fill) throw new Error(`legibleText: cannot read colour "${getComputedStyle(element).backgroundColor}"`);
    const back = element.parentElement ? backdrop(element.parentElement) : ([255, 255, 255, 1] as Rgba);
    return +contrast(over(drawn(fill, element), back), back).toFixed(2);
};

/** Text colour of an element as `#rrggbb`, for asserting which token a stroke or glyph resolved to. */
export const inkHex = (element: Element): string => {
    const [r, g, b] = readInk(getComputedStyle(element).color);
    return `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;
};
