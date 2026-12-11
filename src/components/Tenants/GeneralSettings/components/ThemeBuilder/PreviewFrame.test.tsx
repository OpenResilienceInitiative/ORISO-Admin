// @vitest-environment oriso-jsdom
/**
 * Theme preview via sandboxed iframe (decided 2026-06-11): the REAL
 * app renders /theme-demo with the draft seeds passed as
 * strictly-validated query params — one place to keep correct instead
 * of maintained replicas.
 *
 * Security constraints locked here:
 * - sandbox="allow-scripts allow-same-origin" and nothing else: no
 *   forms, no popups, no top navigation, no downloads. allow-same-origin
 *   is required because the app talks to its API same-origin (proxied);
 *   an opaque origin would send Origin: null and every call would fail
 *   CORS (verified against the production app). The app's module scripts
 *   also need a real origin: with allow-scripts alone /theme-demo stays
 *   blank (checked on Dev, 11 Dec). On a single-domain install (Dev,
 *   Staging: Admin under /admin, app at /) the app is the Admin's own
 *   origin and only same-origin framing is allowed by the app's
 *   frame-ancestors; it already shares cookies and storage with the Admin
 *   in every normal tab, so embedding its own /theme-demo adds no access.
 * - the frame is purely visual: pointer events are blocked.
 * - the URL carries bare hex colour values only.
 *
 * Tests pass a stub `appBaseUrl` and never fall back to configured `appURL`.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ThemeEditorModal } from '.';
import { buildPreviewUrl } from './previewUrl';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const STUB_APP_BASE_URL = 'https://theme-preview.test';
const DRAFT = { accentDark: '#A5000A', accentLight: '#646d78', signal: '#b1005e' };
const STORED = { accentDark: '#0061ff' };

describe('buildPreviewUrl', () => {
    it('carries the seeds as bare hex params on the theme-demo route', () => {
        expect(
            buildPreviewUrl(STUB_APP_BASE_URL, {
                accentDark: '#A5000A',
                accentLight: '#646d78',
                signal: '#b1005e',
            }),
        ).toBe(
            `${STUB_APP_BASE_URL}/theme-demo?themePreviewPrimary=a5000a&themePreviewAccent=646d78&themePreviewSignal=b1005e`,
        );
    });

    // Review on Admin#1764: the picker saves a 3-digit shorthand as given; the phone must show it.
    it('expands a 3-digit shorthand like the saved colour', () => {
        expect(buildPreviewUrl(STUB_APP_BASE_URL, { accentDark: '#006', accentLight: '#fed', signal: '#B00' })).toBe(
            `${STUB_APP_BASE_URL}/theme-demo?themePreviewPrimary=000066&themePreviewAccent=ffeedd&themePreviewSignal=bb0000`,
        );
    });

    it('omits absent optional seeds', () => {
        expect(buildPreviewUrl(STUB_APP_BASE_URL, { accentDark: '#A5000A' })).toBe(
            `${STUB_APP_BASE_URL}/theme-demo?themePreviewPrimary=a5000a`,
        );
    });

    // TenantService feat/grey-warmth-theming + ORISO-Frontend#2981: /theme-demo reads themePreviewWarmth.
    it.each([
        [-4, '-4'],
        [0, '0'],
        [12, '12'],
        [-12, '-12'],
    ])('carries the grey warmth %s as themePreviewWarmth', (greyWarmth, shown) => {
        expect(buildPreviewUrl(STUB_APP_BASE_URL, { accentDark: '#A5000A', greyWarmth })).toBe(
            `${STUB_APP_BASE_URL}/theme-demo?themePreviewPrimary=a5000a&themePreviewWarmth=${shown}`,
        );
    });

    it.each([undefined, null, 13, -13, 2.5, Number.NaN])('omits the grey warmth %s', (greyWarmth) => {
        expect(buildPreviewUrl(STUB_APP_BASE_URL, { accentDark: '#A5000A', greyWarmth: greyWarmth as number })).toBe(
            `${STUB_APP_BASE_URL}/theme-demo?themePreviewPrimary=a5000a`,
        );
    });

    it('returns null without a primary seed (nothing to preview)', () => {
        expect(buildPreviewUrl(STUB_APP_BASE_URL, {})).toBeNull();
    });

    // A blank, relative or non-http base is no app at all: refuse it rather than embed a guess.
    it.each([
        ['empty', ''],
        ['root-relative', '/'],
        ['path-relative', 'theme-preview.test'],
        ['protocol-relative', '//theme-preview.test'],
        ['non-http scheme', 'ftp://theme-preview.test'],
    ])('returns null for a %s base URL', (_label, base) => {
        expect(buildPreviewUrl(base, DRAFT)).toBeNull();
    });

    // ORISO-Frontend#2926: Dev and Staging serve Admin and app on one domain, and the app may only be
    // framed by its own origin. Refusing that origin left the Farben preview empty on every install.
    it('builds the preview on a single-domain install where the app is the Admin origin', () => {
        expect(buildPreviewUrl(window.location.origin, { accentDark: '#A5000A' }, '/admin/')).toBe(
            `${window.location.origin}/theme-demo?themePreviewPrimary=a5000a`,
        );
    });

    it('never points the preview into the Admin itself', () => {
        expect(buildPreviewUrl(`${window.location.origin}/admin`, DRAFT, '/admin/')).toBeNull();
        expect(buildPreviewUrl(`${window.location.origin}/admin/`, DRAFT, '/admin/')).toBeNull();
    });

    // An Admin served at the root of its own host would answer /theme-demo itself: never frame that.
    it('refuses its own origin when the Admin itself is served from the root', () => {
        expect(buildPreviewUrl(window.location.origin, DRAFT, '/')).toBeNull();
        expect(buildPreviewUrl(`${window.location.origin}/beratung`, DRAFT, '/beratung/')).toBeNull();
        expect(buildPreviewUrl(window.location.origin, { accentDark: '#A5000A' }, '/beratung/')).toBe(
            `${window.location.origin}/theme-demo?themePreviewPrimary=a5000a`,
        );
    });

    // CodeRabbit on Admin#1764: the component calls without the third argument, so the build's own
    // base path (import.meta.env.BASE_URL) must decide.
    it('takes the Admin base path from the build when none is passed', () => {
        vi.stubEnv('BASE_URL', '/admin/');
        try {
            expect(buildPreviewUrl(window.location.origin, { accentDark: '#A5000A' })).toBe(
                `${window.location.origin}/theme-demo?themePreviewPrimary=a5000a`,
            );
            expect(buildPreviewUrl(`${window.location.origin}/admin`, DRAFT)).toBeNull();
            // An Admin served from the root cannot tell its own pages from the app's.
            vi.stubEnv('BASE_URL', '/');
            expect(buildPreviewUrl(window.location.origin, { accentDark: '#A5000A' })).toBeNull();
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it('ignores whitespace around the configured app URL', () => {
        expect(buildPreviewUrl(' https://theme-preview.test/ ', { accentDark: '#A5000A' })).toBe(
            'https://theme-preview.test/theme-demo?themePreviewPrimary=a5000a',
        );
    });

    it('accepts a plain http origin (local development)', () => {
        expect(buildPreviewUrl('http://localhost:9001', { accentDark: '#A5000A' })).toBe(
            'http://localhost:9001/theme-demo?themePreviewPrimary=a5000a',
        );
    });

    it('still builds a URL when only the deprecated primary alias is set', () => {
        expect(buildPreviewUrl(STUB_APP_BASE_URL, { primary: '#A5000A', accent: '#646d78' })).toBe(
            `${STUB_APP_BASE_URL}/theme-demo?themePreviewPrimary=a5000a&themePreviewAccent=646d78`,
        );
    });
});

describe('PhoneThemePreview iframe', () => {
    it('renders the sandboxed, non-interactive iframe with the draft seeds', async () => {
        render(
            <ThemeEditorModal
                open
                appBaseUrl={STUB_APP_BASE_URL}
                initialValues={{
                    theming: {
                        primaryColor: DRAFT.accentDark,
                        accent: DRAFT.accentLight,
                        signal: DRAFT.signal,
                    },
                }}
                storedSeeds={STORED}
                locks={{ accentDark: false, accentLight: false, signal: false }}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );

        // The draft phone settles after a short pause (see 'draft phone updates').
        await waitFor(() =>
            expect(
                (screen.getAllByTestId('preview-frame') as HTMLIFrameElement[]).some((frame) =>
                    frame.src.includes('themePreviewPrimary=a5000a'),
                ),
            ).toBe(true),
        );
        const frames = screen.getAllByTestId('preview-frame') as HTMLIFrameElement[];
        expect(frames).toHaveLength(2);

        const draftFrame = frames.find((frame) => frame.src.includes('themePreviewPrimary=a5000a'));
        expect(draftFrame).toBeTruthy();
        expect(draftFrame!.src).toContain(`${STUB_APP_BASE_URL}/theme-demo?themePreviewPrimary=a5000a`);
        expect(draftFrame!.src).toContain('themePreviewAccent=646d78');
        expect(draftFrame!.src).toContain('themePreviewSignal=b1005e');
        expect(draftFrame!.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
        expect(draftFrame!.getAttribute('sandbox')).not.toContain('allow-top-navigation');
        expect(draftFrame!.getAttribute('sandbox')).not.toContain('allow-popups');
        expect(draftFrame!.getAttribute('sandbox')).not.toContain('allow-forms');
        expect(screen.getAllByTestId('preview-frame-shield')).toHaveLength(2);
    });

    it('explains itself when there is nothing to preview yet', () => {
        render(
            <ThemeEditorModal
                open
                appBaseUrl={STUB_APP_BASE_URL}
                initialValues={{ theming: {} }}
                storedSeeds={{}}
                locks={{ accentDark: false, accentLight: false, signal: false }}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );
        expect(screen.getAllByText('theme.builder.preview.empty').length).toBeGreaterThan(0);
    });
});

// ORISO-Helm#368 (AD-03): the mock address bar showed the production host on every environment.
describe('PhoneThemePreview address bar', () => {
    const renderModal = (appBaseUrl: string) =>
        render(
            <ThemeEditorModal
                open
                appBaseUrl={appBaseUrl}
                initialValues={{ theming: { primaryColor: DRAFT.accentDark } }}
                storedSeeds={STORED}
                locks={{ accentDark: false, accentLight: false, signal: false }}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );

    // Shown the way the framed iPhone's Safari shows it: the site's domain without subdomains, one line
    // (ORISO-Frontend#2926: "staging.caritas-onlineberatung.de" broke over two lines).
    it.each([
        ['https://app.example.org/', 'example.org'],
        ['https://staging.caritas-onlineberatung.de', 'caritas-onlineberatung.de'],
        ['https://www.example.org', 'example.org'],
        ['https://dev.oriso.org', 'oriso.org'],
        ['http://localhost:9001', 'localhost:9001'],
        ['http://127.0.0.1:9001', '127.0.0.1:9001'],
        // Never shorten into a bare public suffix: that is a host the install does not serve.
        ['https://beratung.caritas.co.uk', 'caritas.co.uk'],
        ['https://online.caritas.com.au', 'caritas.com.au'],
        ['https://beratung.example.gv.at', 'example.gv.at'],
        ['https://example.org./', 'example.org'],
    ])('shows %s as %s', (appBaseUrl, shown) => {
        renderModal(appBaseUrl);
        const bars = screen.getAllByTestId('preview-address');
        expect(bars).toHaveLength(2);
        bars.forEach((bar) => expect(bar.textContent).toBe(shown));
    });

    it('keeps the full host available to pointer users', () => {
        renderModal('https://staging.caritas-onlineberatung.de');
        screen
            .getAllByTestId('preview-address')
            .forEach((bar) => expect(bar).toHaveAttribute('title', 'staging.caritas-onlineberatung.de'));
    });

    it('shows no host when no app URL is configured', () => {
        renderModal('');
        screen.getAllByTestId('preview-address').forEach((bar) => {
            expect(bar.textContent).toBe('');
        });
        expect(document.body.textContent).not.toContain('example.org');
    });
});

// Review on ORISO-Frontend#2926: with the preview live on single-domain installs, every keystroke
// reloaded the whole app in the draft phone, also for partial colours like "#00".
describe('draft phone updates', () => {
    afterEach(() => vi.useRealTimers());

    const draftSrc = () => (screen.getAllByTestId('preview-frame') as HTMLIFrameElement[]).map((frame) => frame.src)[1];

    it('waits for a pause before it reloads the draft phone', () => {
        vi.useFakeTimers();
        render(
            <ThemeEditorModal
                open
                appBaseUrl={STUB_APP_BASE_URL}
                initialValues={{ theming: { primaryColor: '#A5000A' } }}
                storedSeeds={{ accentDark: '#A5000A' }}
                locks={{ accentDark: false, accentLight: false, signal: false }}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );
        expect(draftSrc()).toContain('themePreviewPrimary=a5000a');

        fireEvent.click(screen.getByRole('button', { name: 'theme.builder.accentDarkColor' }));
        const hex = screen.getByRole('textbox', { name: 'colorSelector.hexInput' });
        // A 3-digit shorthand is a complete colour: it is saved as given and previewed expanded.
        fireEvent.change(hex, { target: { value: '#006' } });
        act(() => vi.advanceTimersByTime(100));
        expect(draftSrc()).toContain('themePreviewPrimary=a5000a');
        act(() => vi.advanceTimersByTime(400));
        expect(draftSrc()).toContain('themePreviewPrimary=000066');

        fireEvent.change(hex, { target: { value: '#00639B' } });
        act(() => vi.advanceTimersByTime(100));
        expect(draftSrc()).toContain('themePreviewPrimary=000066');
        act(() => vi.advanceTimersByTime(400));
        expect(draftSrc()).toContain('themePreviewPrimary=00639b');
    });

    // CodeRabbit on Admin#1764: an edit of another colour while the dark accent is a shorthand
    // must still reach the phone.
    it('keeps the other colours live while the dark accent is a shorthand', () => {
        vi.useFakeTimers();
        render(
            <ThemeEditorModal
                open
                appBaseUrl={STUB_APP_BASE_URL}
                initialValues={{ theming: { primaryColor: '#A5000A', accent: '#FFE2DE' } }}
                storedSeeds={{ accentDark: '#A5000A', accentLight: '#FFE2DE' }}
                locks={{ accentDark: false, accentLight: false, signal: false }}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'theme.builder.accentDarkColor' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'colorSelector.hexInput' }), {
            target: { value: '#006' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'theme.builder.accentLightColor' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'colorSelector.hexInput' }), {
            target: { value: '#123456' },
        });
        act(() => vi.advanceTimersByTime(400));

        expect(draftSrc()).toContain('themePreviewAccent=123456');
        expect(draftSrc()).toContain('themePreviewPrimary=000066');
    });

    it('sends the grey warmth to the draft phone after the pause', () => {
        vi.useFakeTimers();
        render(
            <ThemeEditorModal
                open
                appBaseUrl={STUB_APP_BASE_URL}
                initialValues={{ theming: { primaryColor: '#A5000A', greyWarmth: 2 } }}
                storedSeeds={{ accentDark: '#A5000A', greyWarmth: 2 }}
                locks={{ accentDark: false, accentLight: false, signal: false }}
                onCancel={() => {}}
                onSubmit={() => {}}
            />,
        );
        expect(draftSrc()).toContain('themePreviewWarmth=2');

        fireEvent.change(screen.getByRole('slider', { name: 'settings.colors.greyWarmth' }), {
            target: { value: '-6' },
        });
        act(() => vi.advanceTimersByTime(100));
        expect(draftSrc()).toContain('themePreviewWarmth=2');
        act(() => vi.advanceTimersByTime(400));
        expect(draftSrc()).toContain('themePreviewWarmth=-6');
    });
});
