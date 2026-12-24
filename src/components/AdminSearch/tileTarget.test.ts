import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { findTile, HIGHLIGHT_ATTRIBUTE, readTileTarget, revealTile, withTileTarget } from './tileTarget';

describe('tile target in the URL', () => {
    it('round-trips a title key', () => {
        const url = withTileTarget('/admin/theme-settings/legal#old', 'legal.imprint.title');

        expect(url).toBe('/admin/theme-settings/legal#tile=legal.imprint.title');
        expect(readTileTarget('#tile=legal.imprint.title')).toBe('legal.imprint.title');
    });

    it('leaves a route without tile alone and ignores other hashes', () => {
        expect(withTileTarget('/admin/home')).toBe('/admin/home');
        expect(readTileTarget('#section-2')).toBeNull();
    });
});

describe('a link that was edited by hand', () => {
    // Found by the automated security review: a malformed hash threw inside the layout's effect.
    it.each(['#tile=%', '#tile=%E0%A4%A', '#tile=%zz'])('reads %s as "no tile" instead of throwing', (hash) => {
        expect(() => readTileTarget(hash)).not.toThrow();
        expect(readTileTarget(hash)).toBeNull();
    });

    it('finds keys with quotes, backslashes and line breaks without building a selector from them', () => {
        const key = 'a"b\\c\nd';

        document.body.innerHTML = '<div data-search-tile="plain"></div>';
        const odd = document.createElement('div');

        odd.setAttribute('data-search-tile', key);
        document.body.appendChild(odd);

        expect(() => findTile(document, key)).not.toThrow();
        expect(findTile(document, key)).toBe(odd);
        expect(findTile(document, 'missing"]')).toBeNull();
    });
});

describe('revealTile', () => {
    // jsdom has no scrollIntoView; the stub must not leak into other tests of the same worker.
    const originalScrollIntoView = Element.prototype.scrollIntoView;

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.innerHTML = '';
        Element.prototype.scrollIntoView = vi.fn();
    });

    afterEach(() => {
        vi.useRealTimers();

        if (originalScrollIntoView) {
            Element.prototype.scrollIntoView = originalScrollIntoView;
        } else {
            Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
        }
    });

    it.each([
        ['centres a tile that fits', 300, 'center', ''],
        ['starts a tile taller than the screen below the page header', 2000, 'start', '116px'],
    ])('%s', (_name, height, block, margin) => {
        document.body.innerHTML = '<div data-admin-page-header></div><div data-search-tile="a.b"></div>';
        const element = findTile(document, 'a.b') as HTMLElement;
        const header = document.querySelector('[data-admin-page-header]') as HTMLElement;

        header.getBoundingClientRect = () => ({ height: 108 } as DOMRect);
        element.getBoundingClientRect = () => ({ height } as DOMRect);

        revealTile('a.b');

        expect(element.scrollIntoView).toHaveBeenCalledWith({ block, behavior: 'smooth' });
        expect(element.style.scrollMarginTop).toBe(margin);
    });

    it('highlights a tile that is already there and removes the mark again', () => {
        document.body.innerHTML = '<div data-search-tile="a.b"></div>';
        revealTile('a.b');

        const element = findTile(document, 'a.b') as HTMLElement;

        expect(element.getAttribute(HIGHLIGHT_ATTRIBUTE)).toBe('true');
        expect(element.scrollIntoView).toHaveBeenCalled();

        vi.advanceTimersByTime(3000);

        expect(element.hasAttribute(HIGHLIGHT_ATTRIBUTE)).toBe(false);
    });

    it('measures against the scroll area, which is shorter than the window', () => {
        document.body.innerHTML = '<main style="overflow-y: auto"><div data-search-tile="a.b"></div></main>';
        const element = findTile(document, 'a.b') as HTMLElement;

        Object.defineProperty(document.querySelector('main'), 'clientHeight', { value: window.innerHeight - 72 });
        element.getBoundingClientRect = () => ({ height: window.innerHeight - 50 } as DOMRect);

        revealTile('a.b');

        expect(element.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
    });

    it('waits for a section that opens later before it scrolls there', async () => {
        document.body.innerHTML = `
            <button aria-controls="late-body" aria-expanded="false"></button>
            <div id="late-body" hidden><section data-search-tile="side.chat"></section></div>`;
        const body = document.getElementById('late-body') as HTMLElement;

        // Like React: the click is handled now, the section is shown afterwards.
        document.querySelector('button')?.addEventListener('click', () => {
            queueMicrotask(() => body.removeAttribute('hidden'));
        });

        const shownWhenScrolled: boolean[] = [];

        Element.prototype.scrollIntoView = vi.fn(() => shownWhenScrolled.push(!body.hidden));

        revealTile('side.chat');

        expect(shownWhenScrolled).toEqual([]);
        await vi.advanceTimersByTimeAsync(50);
        expect(shownWhenScrolled).toEqual([true]);
    });

    it('takes the header of the tile own page, not an earlier one', () => {
        document.body.innerHTML = `
            <div><div data-admin-page-header class="other"></div></div>
            <div><div data-admin-page-header class="own"></div><div data-search-tile="a.b"></div></div>`;
        const element = findTile(document, 'a.b') as HTMLElement;
        const heightOf = (selector: string, height: number) => {
            (document.querySelector(selector) as HTMLElement).getBoundingClientRect = () => ({ height } as DOMRect);
        };

        heightOf('.other', 300);
        heightOf('.own', 108);
        element.getBoundingClientRect = () => ({ height: 2000 } as DOMRect);

        revealTile('a.b');

        expect(element.style.scrollMarginTop).toBe('116px');
    });

    it('opens the folded tile and section around a target before scrolling to it', () => {
        document.body.innerHTML = `
            <button aria-controls="tile-body" aria-expanded="false"></button>
            <div id="tile-body" hidden>
                <button aria-controls="section-body" aria-expanded="false"></button>
                <div id="section-body" hidden><section data-search-tile="side.chat"></section></div>
            </div>`;
        const opened: string[] = [];
        document.querySelectorAll<HTMLButtonElement>('button').forEach((button) =>
            button.addEventListener('click', () => {
                const id = button.getAttribute('aria-controls') as string;
                opened.push(id);
                (document.getElementById(id) as HTMLElement).hidden = false;
                button.setAttribute('aria-expanded', 'true');
            }),
        );

        revealTile('side.chat');

        expect(opened).toEqual(['tile-body', 'section-body']);
        expect(findTile(document, 'side.chat')?.scrollIntoView).toHaveBeenCalled();
    });

    it('leaves an open tile alone', () => {
        document.body.innerHTML = `
            <button aria-controls="open-body" aria-expanded="true"></button>
            <div id="open-body"><div data-search-tile="x"></div></div>`;
        const click = vi.fn();
        document.querySelector('button')?.addEventListener('click', click);

        revealTile('x');

        expect(click).not.toHaveBeenCalled();
    });

    it('leaves the focus where it is unless asked to move it', () => {
        document.body.innerHTML = '<button id="origin"></button><div data-search-tile="a.b"></div>';
        (document.getElementById('origin') as HTMLElement).focus();

        revealTile('a.b');

        expect(document.activeElement?.id).toBe('origin');
    });

    it('moves the focus to the header toggle of the tile when asked', () => {
        document.body.innerHTML = `
            <button id="origin"></button>
            <div data-search-tile="a.b">
                <button id="edit-icon"></button>
                <button id="toggle" aria-expanded="true" aria-controls="body"></button>
                <div id="body"><button id="inside"></button></div>
            </div>`;
        (document.getElementById('origin') as HTMLElement).focus();

        revealTile('a.b', { focus: true });

        expect(document.activeElement?.id).toBe('toggle');
        expect(findTile(document, 'a.b')?.hasAttribute('tabindex')).toBe(false);
    });

    it('focuses a tile without a header toggle itself', () => {
        document.body.innerHTML = '<button id="origin"></button><section data-search-tile="a.b"></section>';
        (document.getElementById('origin') as HTMLElement).focus();

        revealTile('a.b', { focus: true });

        const element = findTile(document, 'a.b') as HTMLElement;

        expect(document.activeElement).toBe(element);
        expect(element.getAttribute('tabindex')).toBe('-1');
    });

    it('waits for a tile that renders later', async () => {
        revealTile('late.tile');
        document.body.innerHTML = '<div data-search-tile="late.tile"></div>';
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(0);

        expect((findTile(document, 'late.tile') as HTMLElement).getAttribute(HIGHLIGHT_ATTRIBUTE)).toBe('true');
    });

    // Found in review: nothing covered the cancel of a highlight that is showing (the page was left).
    it('takes the mark off and stops the timer when cancelled while it shows', () => {
        document.body.innerHTML = '<div data-search-tile="a.b"></div>';
        const cancel = revealTile('a.b');
        const element = findTile(document, 'a.b') as HTMLElement;

        expect(element.getAttribute(HIGHLIGHT_ATTRIBUTE)).toBe('true');

        cancel();

        expect(element.hasAttribute(HIGHLIGHT_ATTRIBUTE)).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('does not reveal a tile that renders after it was cancelled', async () => {
        const cancel = revealTile('late.tile');

        cancel();
        document.body.innerHTML = '<div data-search-tile="late.tile"></div>';
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(0);

        expect((findTile(document, 'late.tile') as HTMLElement).hasAttribute(HIGHLIGHT_ATTRIBUTE)).toBe(false);
    });

    it('gives up quietly and can be cancelled', () => {
        const cancel = revealTile('never', { timeoutMs: 100 });

        vi.advanceTimersByTime(200);

        expect(() => cancel()).not.toThrow();
    });
});
