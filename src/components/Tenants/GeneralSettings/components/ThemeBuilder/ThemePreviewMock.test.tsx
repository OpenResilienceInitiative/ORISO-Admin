// @vitest-environment oriso-jsdom
/**
 * Theme preview as a static mock-up (product owner, 11 Dec): the two phones draw a small chat screen
 * inside the Admin in the stored and the draft colours. No iframe, no app URL, nothing loaded from
 * another page: the colours come from `computeOrisoPalette` as CSS custom properties on the mock.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { computeOrisoPalette } from '../../../../../utils/theme/orisoScheme';
import { ThemeEditorModal } from '.';
import { ThemePreviewMock } from './ThemePreviewMock';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const locks = { accentDark: false, accentLight: false, signal: false };

const mocks = () => screen.getAllByTestId('theme-preview-mock');
const token = (element: HTMLElement, name: string) => element.style.getPropertyValue(name);

const renderModal = (stored: { accentDark?: string; accentLight?: string; signal?: string }) =>
    render(
        <ThemeEditorModal
            open
            initialValues={{
                theming: { primaryColor: stored.accentDark, accent: stored.accentLight, signal: stored.signal },
            }}
            storedSeeds={stored}
            locks={locks}
            onCancel={() => {}}
            onSubmit={() => {}}
        />,
    );

const typeHex = (fieldLabel: string, value: string) => {
    fireEvent.click(screen.getByRole('button', { name: fieldLabel }));
    fireEvent.change(screen.getByRole('textbox', { name: 'colorSelector.hexInput' }), { target: { value } });
};

describe('ThemePreviewMock', () => {
    it('puts the palette of the seeds on its root as custom properties', () => {
        const seeds = { accentDark: '#00639b', accentLight: '#d6e6ef', signal: '#b1005e' };
        render(<ThemePreviewMock seeds={seeds} />);
        const { tokens } = computeOrisoPalette(seeds);
        const root = screen.getByTestId('theme-preview-mock');

        expect(token(root, '--m3-primary')).toBe(tokens['--m3-primary']);
        expect(token(root, '--m3-on-primary')).toBe(tokens['--m3-on-primary']);
        expect(token(root, '--m3-primary-container')).toBe('#d6e6ef');
        expect(token(root, '--m3-error')).toBe('#b1005e');
        expect(token(root, '--m3-surface')).toBe(tokens['--m3-surface']);
        expect(token(root, '--m3-on-surface')).toBe(tokens['--m3-on-surface']);
        // Only the M3 roles the mock's styles read: no Admin chrome tokens leak into the picture.
        Array.from(root.style)
            .filter((name) => name.startsWith('--'))
            .forEach((name) => expect(name).toMatch(/^--m3-/));
    });

    it('expands a 3-digit shorthand like the saved colour', () => {
        render(<ThemePreviewMock seeds={{ accentDark: '#006', accentLight: '#fed', signal: '#B00' }} />);
        const root = screen.getByTestId('theme-preview-mock');

        expect(token(root, '--m3-primary')).toBe('#000066');
        expect(token(root, '--m3-primary-container')).toBe('#ffeedd');
        expect(token(root, '--m3-error')).toBe('#bb0000');
    });

    it('is a picture only: hidden from screen readers, inert, nothing focusable', () => {
        const { container } = render(<ThemePreviewMock seeds={{ accentDark: '#a5000a' }} />);
        const root = screen.getByTestId('theme-preview-mock');

        expect(root).toHaveAttribute('aria-hidden', 'true');
        expect(root).toHaveAttribute('inert');
        expect(container.querySelectorAll('button, input, textarea, select, a[href], [tabindex]')).toHaveLength(0);
    });
});

describe('ThemeEditorModal phones', () => {
    beforeEach(() => {
        vi.spyOn(globalThis, 'fetch');
        vi.spyOn(XMLHttpRequest.prototype, 'open');
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('draws two mock-ups and no iframe, without loading anything', () => {
        renderModal({ accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#b1005e' });

        expect(mocks()).toHaveLength(2);
        expect(document.querySelector('iframe')).toBeNull();
        expect(globalThis.fetch).not.toHaveBeenCalled();
        expect(XMLHttpRequest.prototype.open).not.toHaveBeenCalled();
    });

    it('names each phone for screen readers instead of announcing the fake controls', () => {
        renderModal({ accentDark: '#a5000a' });

        expect(
            screen.getByRole('figure', {
                name: 'theme.builder.preview.current',
                description: 'theme.builder.preview.mockCurrent',
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('figure', {
                name: 'theme.builder.preview.new',
                description: 'theme.builder.preview.mockNew',
            }),
        ).toBeInTheDocument();
        // The fake chat is no part of the accessibility tree: no button, no text field.
        expect(screen.queryByRole('button', { name: 'theme.builder.preview.mock.send' })).toBeNull();
        expect(screen.queryByRole('textbox', { name: 'theme.builder.preview.mock.field' })).toBeNull();
    });

    it('updates the draft phone after a pause and leaves the stored phone as it is', () => {
        vi.useFakeTimers();
        renderModal({ accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#b1005e' });
        const [stored, draft] = mocks();
        expect(token(draft, '--m3-primary')).toBe('#a5000a');

        typeHex('theme.builder.accentDarkColor *', '#00639B');
        act(() => vi.advanceTimersByTime(100));
        expect(token(draft, '--m3-primary')).toBe('#a5000a');
        act(() => vi.advanceTimersByTime(400));
        expect(token(draft, '--m3-primary')).toBe('#00639b');

        typeHex('theme.builder.signalColor', '#123456');
        act(() => vi.advanceTimersByTime(400));
        expect(token(draft, '--m3-error')).toBe('#123456');

        expect(token(stored, '--m3-primary')).toBe('#a5000a');
        expect(token(stored, '--m3-error')).toBe('#b1005e');
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('shows a 3-digit shorthand expanded in the draft phone', () => {
        vi.useFakeTimers();
        renderModal({ accentDark: '#a5000a', accentLight: '#ffe2de' });

        typeHex('theme.builder.accentDarkColor *', '#006');
        act(() => vi.advanceTimersByTime(400));

        expect(token(mocks()[1], '--m3-primary')).toBe('#000066');
    });

    // CodeRabbit on Admin#1764: an edit of another colour while the dark accent is a partial value
    // must still reach the phone, which keeps the last full dark accent.
    it('keeps the other colours live while the dark accent is incomplete', () => {
        vi.useFakeTimers();
        renderModal({ accentDark: '#a5000a', accentLight: '#ffe2de' });

        typeHex('theme.builder.accentDarkColor *', '#00');
        typeHex('theme.builder.accentLightColor', '#123456');
        act(() => vi.advanceTimersByTime(400));

        expect(token(mocks()[1], '--m3-primary-container')).toBe('#123456');
        expect(token(mocks()[1], '--m3-primary')).toBe('#a5000a');
    });

    // Grautonwärme (ORISO-Frontend#2981): the draft phone's greys follow the slider after the pause.
    it('tints the draft phone with the grey warmth after the pause', () => {
        vi.useFakeTimers();
        render(
            <ThemeEditorModal
                open
                initialValues={{ theming: { primaryColor: '#A5000A', greyWarmth: 2 } }}
                storedSeeds={{ accentDark: '#A5000A', greyWarmth: 2 }}
                locks={locks}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );
        const [stored, draft] = mocks();
        const warm2 = computeOrisoPalette({ accentDark: '#a5000a', greyWarmth: 2 }).tokens['--m3-surface'];
        const cool6 = computeOrisoPalette({ accentDark: '#a5000a', greyWarmth: -6 }).tokens['--m3-surface'];
        expect(warm2).not.toBe(computeOrisoPalette({ accentDark: '#a5000a' }).tokens['--m3-surface']);
        expect(token(draft, '--m3-surface')).toBe(warm2);

        fireEvent.change(screen.getByRole('slider', { name: 'settings.colors.greyWarmth' }), {
            target: { value: '-6' },
        });
        act(() => vi.advanceTimersByTime(100));
        expect(token(draft, '--m3-surface')).toBe(warm2);
        act(() => vi.advanceTimersByTime(400));
        expect(token(draft, '--m3-surface')).toBe(cool6);
        expect(token(stored, '--m3-surface')).toBe(warm2);
    });

    it('explains itself when there is no main colour yet', () => {
        render(
            <ThemeEditorModal
                open
                initialValues={{ theming: {} }}
                storedSeeds={{}}
                locks={locks}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );
        expect(screen.getAllByText('theme.builder.preview.empty')).toHaveLength(2);
        expect(screen.queryByTestId('theme-preview-mock')).toBeNull();
    });
});
