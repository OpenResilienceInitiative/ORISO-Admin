import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ProductTourTooltip } from './ProductTourTooltip';

const translations: Record<string, string> = {
    't.title': 'Mandanten verwalten',
    't.content': 'Hier verwalten Sie <br /> Ihre Mandanten.',
    'productTour.next': 'Weiter',
    'productTour.skipStep': 'Schritt überspringen',
    'productTour.back': 'Zurück',
    'productTour.done': 'Fertig',
    'productTour.step': 'Schritt',
    'productTour.of': 'von',
    'productTour.close': 'Tour schließen',
    'productTour.speech.read': 'Schritt vorlesen',
    'productTour.speech.stop': 'Vorlesen stoppen',
};

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string) => translations[key] ?? key,
        i18n: {
            language: 'de',
            getResource: (language: string, _namespace: string, key: string) =>
                language === 'de' ? translations[key] : undefined,
        },
    }),
}));

const baseProps = (over: Record<string, any> = {}) => ({
    index: 1,
    size: 4,
    isLastStep: false,
    continuous: true,
    step: {
        title: 't.title',
        content: 't.content',
    },
    backProps: { onClick: vi.fn(), 'aria-label': 'back' },
    closeProps: { onClick: vi.fn(), 'aria-label': 'close' },
    primaryProps: { onClick: vi.fn(), 'aria-label': 'primary' },
    skipProps: { onClick: vi.fn(), 'aria-label': 'skip' },
    tooltipProps: { 'aria-modal': true },
    controls: {
        next: vi.fn(),
        prev: vi.fn(),
        skip: vi.fn(),
        close: vi.fn(),
    },
    ...over,
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

const testVoice = (lang: string, localService = true): SpeechSynthesisVoice => ({
    default: false,
    lang,
    localService,
    name: lang,
    voiceURI: lang,
});

class TestUtterance {
    constructor(public text: string) {}
}

const installSpeech = (initialVoices: SpeechSynthesisVoice[]) => {
    const synth = new EventTarget();
    const getVoices = vi.fn(() => initialVoices);
    const speak = vi.fn<(utterance: SpeechSynthesisUtterance) => void>();
    const cancel = vi.fn();
    vi.stubGlobal('SpeechSynthesisUtterance', TestUtterance);
    vi.stubGlobal('speechSynthesis', Object.assign(synth, { getVoices, speak, cancel }));
    return { synth, getVoices, speak, cancel };
};

describe('ProductTourTooltip (admin)', () => {
    it('speaks only the translated step copy in a matching local voice and toggles off', () => {
        const german = testVoice('de-DE');
        const { speak, cancel } = installSpeech([testVoice('en-US'), testVoice('de-AT', false), german]);
        render(<ProductTourTooltip {...(baseProps() as any)} />);

        expect(speak).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Schritt vorlesen' }));
        expect(speak).toHaveBeenCalledWith(
            expect.objectContaining({
                lang: 'de-DE',
                voice: german,
                text: 'Mandanten verwalten. Hier verwalten Sie Ihre Mandanten.',
            }),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Vorlesen stoppen' }));
        expect(cancel).toHaveBeenCalledOnce();
        expect(screen.getByRole('button', { name: 'Schritt vorlesen' })).toBeVisible();
    });

    it('waits for new local voices and never reads untranslated steps', () => {
        const { synth, getVoices, speak } = installSpeech([testVoice('en-US'), testVoice('de-DE', false)]);
        const { rerender } = render(<ProductTourTooltip {...(baseProps() as any)} />);
        expect(screen.queryByRole('button', { name: 'Schritt vorlesen' })).toBeNull();
        getVoices.mockReturnValue([testVoice('de-DE')]);
        act(() => synth.dispatchEvent(new Event('voiceschanged')));
        expect(screen.getByRole('button', { name: 'Schritt vorlesen' })).toBeVisible();

        rerender(
            <ProductTourTooltip {...(baseProps({ step: { title: 't.title', content: 't.untranslated' } }) as any)} />,
        );
        expect(screen.queryByRole('button', { name: 'Schritt vorlesen' })).toBeNull();
        expect(speak).not.toHaveBeenCalled();
    });

    it('cancels its own speech on automatic step change, close and unmount', () => {
        const { cancel } = installSpeech([testVoice('de-DE')]);
        const props = baseProps();
        const { rerender, unmount } = render(<ProductTourTooltip {...(props as any)} />);
        const read = () => fireEvent.click(screen.getByRole('button', { name: 'Schritt vorlesen' }));
        read();
        rerender(<ProductTourTooltip {...({ ...props, index: 2 } as any)} />);
        expect(cancel).toHaveBeenCalledTimes(1);
        read();
        fireEvent.click(screen.getByRole('button', { name: 'Tour schließen' }));
        expect(cancel).toHaveBeenCalledTimes(2);
        expect(props.controls.skip).toHaveBeenCalledWith('button_close');
        read();
        unmount();
        expect(cancel).toHaveBeenCalledTimes(3);
    });

    it('renders translated title and html content as a dialog', () => {
        render(<ProductTourTooltip {...(baseProps() as any)} />);

        expect(screen.getByRole('alertdialog')).toBeTruthy();
        expect(screen.getByText('Mandanten verwalten')).toBeTruthy();
        expect(screen.getByText(/Ihre Mandanten/, { exact: false })).toBeTruthy();
    });

    it('shows step progress and bullets', () => {
        render(<ProductTourTooltip {...(baseProps() as any)} />);

        expect(screen.getByText('Schritt 2 von 4')).toBeTruthy();
        expect(screen.getByRole('alertdialog').querySelectorAll('.productTourTooltip__bullet')).toHaveLength(4);
    });

    it('counts only the steps actually shown when the adapter skipped some', () => {
        render(
            <ProductTourTooltip
                {...(baseProps({
                    index: 3,
                    step: { title: 't.title', content: 't.content', data: { progress: { position: 2, total: 3 } } },
                }) as any)}
            />,
        );

        expect(screen.getByText('Schritt 3 von 3')).toBeTruthy();
        const bullets = screen.getByRole('alertdialog').querySelectorAll('.productTourTooltip__bullet');
        expect(bullets).toHaveLength(3);
        expect(bullets[2].classList.contains('productTourTooltip__bullet--active')).toBe(true);
    });

    it('hides the back button on the first step and shows done on the last', () => {
        const { unmount } = render(<ProductTourTooltip {...(baseProps({ index: 0 }) as any)} />);
        expect(screen.queryByText('Zurück')).toBeNull();
        unmount();

        render(<ProductTourTooltip {...(baseProps({ index: 3, isLastStep: true }) as any)} />);
        expect(screen.getByText('Fertig')).toBeTruthy();
        expect(screen.queryByText('Weiter')).toBeNull();
    });

    it('strips scriptable markup from translated content', () => {
        translations['t.evil'] =
            'Sicher<br /><script>window.hacked = true;</script><img src=x onerror="window.hacked=true" />';
        render(
            <ProductTourTooltip
                {...(baseProps({
                    step: { title: 't.title', content: 't.evil' },
                }) as any)}
            />,
        );

        const content = document.querySelector('.productTourTooltip__content')!;
        expect(content.innerHTML).not.toContain('<script');
        expect(content.innerHTML).not.toContain('onerror');
        expect(content.innerHTML).toContain('<br');
        expect((window as any).hacked).toBeUndefined();
    });

    it('wires next, back and close to the joyride tour controls', () => {
        const props = baseProps();
        render(<ProductTourTooltip {...(props as any)} />);

        fireEvent.click(screen.getByText('Weiter'));
        fireEvent.click(screen.getByText('Zurück'));
        fireEvent.click(screen.getByLabelText('Tour schließen'));

        expect(props.controls.next).toHaveBeenCalled();
        expect(props.controls.prev).toHaveBeenCalled();
        expect(props.controls.skip).toHaveBeenCalled();
    });

    it('offers a focusable Skip on an action step without activating the highlighted control', () => {
        const activate = vi.fn();
        const props = baseProps({
            step: {
                title: 't.title',
                content: 't.content',
                target: '[data-tour-target="action"]',
                data: { advanceOn: { type: 'click' } },
            },
        });
        render(
            <>
                <button type="button" data-tour-target="action" onClick={activate}>
                    Speichern
                </button>
                <ProductTourTooltip {...(props as any)} />
            </>,
        );

        expect(screen.queryByText('Weiter')).toBeNull();
        expect(screen.getByText('productTour.clickToContinue')).toBeTruthy();
        const skipStep = screen.getByRole('button', { name: 'Schritt überspringen' });
        skipStep.focus();
        expect(document.activeElement).toBe(skipStep);
        fireEvent.click(skipStep);
        expect(activate).not.toHaveBeenCalled();
        expect(props.controls.next).toHaveBeenCalledOnce();
        expect(props.controls.skip).not.toHaveBeenCalled();
    });

    it('falls back to Next when the click target is disabled (e.g. licence limit)', () => {
        const host = document.createElement('div');
        host.innerHTML = '<span data-tour-target="users-new"><button type="button" disabled>Neu</button></span>';
        document.body.appendChild(host);
        render(
            <ProductTourTooltip
                {...(baseProps({
                    step: {
                        title: 't.title',
                        content: 't.content',
                        target: '[data-tour-target="users-new"]',
                        data: { advanceOn: { type: 'click' } },
                    },
                }) as any)}
            />,
        );

        expect(screen.getByText('Weiter')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Schritt überspringen' })).toBeNull();
        expect(screen.getByText('productTour.clickUnavailable')).toBeTruthy();
        host.remove();
    });

    it('hides Back when the step asks for it', () => {
        render(
            <ProductTourTooltip
                {...(baseProps({ step: { title: 't.title', content: 't.content', data: { hideBack: true } } }) as any)}
            />,
        );

        expect(screen.queryByText('Zurück')).toBeNull();
        expect(screen.getByText('Weiter')).toBeTruthy();
    });

    it('opens the example dialog from the tooltip', () => {
        render(
            <ProductTourTooltip
                {...(baseProps({
                    step: { title: 't.title', content: 't.content', data: { preview: 'legal-ladder' } },
                }) as any)}
            />,
        );

        fireEvent.click(screen.getByText('productTour.preview.legal-ladder.button'));

        expect(screen.getByTestId('tour-preview-dialog')).toBeTruthy();
        expect(screen.getAllByText('productTour.preview.legal-ladder.title').length).toBeGreaterThan(0);
    });
});
