import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { useStickyPageHeaderOffset } from './useStickyPageHeaderOffset';

type Callback = (entries: Array<{ target: Element }>) => void;
const observers: Array<{ callback: Callback; targets: Element[] }> = [];

class FakeResizeObserver {
    private readonly record: { callback: Callback; targets: Element[] };

    constructor(callback: Callback) {
        this.record = { callback, targets: [] };
        observers.push(this.record);
    }

    observe(target: Element) {
        this.record.targets.push(target);
    }

    unobserve(target: Element) {
        this.record.targets = this.record.targets.filter((observed) => observed !== target);
    }

    disconnect() {
        this.record.targets = [];
    }
}

const Probe = () => {
    const ref = useRef<HTMLDivElement>(null);
    const offset = useStickyPageHeaderOffset(ref);
    return (
        <div ref={ref} data-testid="probe" data-offset={offset}>
            probe
        </div>
    );
};

const setHeight = (element: Element, height: number) => {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ height } as DOMRect);
};

describe('useStickyPageHeaderOffset', () => {
    beforeEach(() => {
        observers.length = 0;
        vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('is 0 when the page has no sticky header (phone layout, stories)', () => {
        render(<Probe />);
        expect(screen.getByTestId('probe')).toHaveAttribute('data-offset', '0');
    });

    it('returns the height of the page header that sits above the list, and follows it when it changes', () => {
        const { container } = render(
            <div>
                <div data-admin-page-header>tabs</div>
                <Probe />
            </div>,
        );
        const header = container.querySelector('[data-admin-page-header]')!;
        setHeight(header, 132);
        act(() => observers.forEach(({ callback, targets }) => callback(targets.map((target) => ({ target })))));
        expect(screen.getByTestId('probe')).toHaveAttribute('data-offset', '132');

        setHeight(header, 96);
        act(() => observers.forEach(({ callback, targets }) => callback(targets.map((target) => ({ target })))));
        expect(screen.getByTestId('probe')).toHaveAttribute('data-offset', '96');
    });

    it('ignores a page header that belongs to another page section', () => {
        const { container } = render(
            <div>
                <section>
                    <div data-admin-page-header>someone else</div>
                </section>
                <section>
                    <Probe />
                </section>
            </div>,
        );
        // A real height, delivered the way a resize would: a hook that read this header would report 132.
        setHeight(container.querySelector('[data-admin-page-header]')!, 132);
        act(() => observers.forEach(({ callback, targets }) => callback(targets.map((target) => ({ target })))));
        expect(screen.getByTestId('probe')).toHaveAttribute('data-offset', '0');
    });

    it('picks up a page header that mounts later (phone → desktop width) and drops one that unmounts', async () => {
        const { container } = render(
            <div data-testid="page">
                <Probe />
            </div>,
        );
        expect(screen.getByTestId('probe')).toHaveAttribute('data-offset', '0');

        const page = screen.getByTestId('page');
        const header = document.createElement('div');
        header.setAttribute('data-admin-page-header', '');
        setHeight(header, 120);
        await act(async () => {
            page.insertBefore(header, page.firstChild);
            await Promise.resolve();
        });
        expect(screen.getByTestId('probe')).toHaveAttribute('data-offset', '120');

        await act(async () => {
            header.remove();
            await Promise.resolve();
        });
        expect(screen.getByTestId('probe')).toHaveAttribute('data-offset', '0');
        expect(container).toBeTruthy();
    });
});
