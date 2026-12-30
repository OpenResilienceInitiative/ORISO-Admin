// @vitest-environment oriso-jsdom
/**
 * ThemeBuilder — three seed inputs (accent dark/light + signal) and seed-only save.
 * Colour-picker half lifted from closed PR #125; the phone mock-ups are covered in ThemePreviewMock.test.tsx.
 * Also covers save-time rejection when the brand seed cannot yield a palette (#1256).
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';
import { Modal } from '../../../../Modal';
import { computeOrisoPalette } from '../../../../../utils/theme/orisoScheme';
import { ThemeBuilder, ThemeEditorModal } from './index';

const mutateSpy = vi.fn();
const saving = vi.hoisted(() => ({ pending: false }));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('./MiniChatPreview', () => ({
    MiniChatPreview: () => <div data-testid="theme-preview" />,
}));

vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: () => ({
        data: {
            theming: {
                primaryColor: '#a5000a',
                secondaryColor: null,
                accent: '#ffe2de',
                signal: '#b1005e',
            },
        },
        isLoading: false,
        mutate: mutateSpy,
        isPending: saving.pending,
    }),
}));

const publicTenant = vi.hoisted(() => ({ isLoading: false }));

vi.mock('../../../../../hooks/usePublicTenantData.hook', () => ({
    usePublicTenantData: () => ({ data: undefined, isLoading: publicTenant.isLoading }),
}));

vi.mock('../../../../../hooks/usePlatformBranding.hook', () => ({
    usePublicPlatformBranding: () => ({ data: null, isLoading: false }),
}));

vi.mock('../../../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: { serverSettingsMeta: undefined } }),
}));

const usableInitialValues = {
    theming: {
        primaryColor: '#a5000a',
        accent: '#ffe2de',
        signal: '#b1005e',
    },
};

const unusableInitialValues = {
    theming: {
        primaryColor: '#000000',
        accent: '#ffe2de',
        signal: '#b1005e',
    },
};

const locks = { accentDark: false, accentLight: false, signal: false };

describe('ThemeBuilder', () => {
    it('offers the three seed inputs: main, accent, signal', async () => {
        render(<ThemeBuilder tenantId="1" />);
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));

        const dialog = await waitFor(() => {
            const modal = document.querySelector('.ant-modal-content');
            expect(modal).toBeTruthy();
            return modal as HTMLElement;
        });

        expect(within(dialog).getByRole('button', { name: 'theme.builder.accentDarkColor *' })).toBeInTheDocument();
        expect(within(dialog).getByRole('button', { name: 'theme.builder.accentLightColor' })).toBeInTheDocument();
        expect(within(dialog).getByRole('button', { name: 'theme.builder.signalColor' })).toBeInTheDocument();
        expect(within(dialog).queryByText('theme.builder.summary.alertLabel')).not.toBeInTheDocument();
    });

    // CodeRabbit on Admin#1764: closing the dialog must hand focus back to Bearbeiten.
    it('returns focus to the edit button when the dialog closes', async () => {
        const user = userEvent.setup();
        render(<ThemeBuilder tenantId="1" />);
        const edit = screen.getByRole('button', { name: 'edit' });
        await user.click(edit);
        await screen.findByTestId('theme-editor-dialog');

        await user.click(screen.getByRole('button', { name: 'card.edit.cancel' }));

        await waitFor(() => expect(edit).toHaveFocus());
    });

    // Review on Admin#1764: the inherited Träger colours decide the form's start values, so the
    // editor must not open before they are loaded.
    it('does not offer editing while the inherited colours are loading', () => {
        publicTenant.isLoading = true;
        try {
            render(<ThemeBuilder tenantId="1" />);
            expect(screen.queryByRole('button', { name: 'edit' })).not.toBeInTheDocument();
        } finally {
            publicTenant.isLoading = false;
        }
    });

    // Review on Admin#1764: a cancelled draft must not flash in the "new" phone on reopen.
    it('reopens with the stored colours, not the cancelled draft', async () => {
        const user = userEvent.setup();
        render(<ThemeBuilder tenantId="1" />);
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(await screen.findByRole('radio', { name: 'theme.builder.presets.blue' }));
        // Let the draft phone settle on the cancelled colour first.
        await waitFor(() =>
            expect(screen.getAllByTestId('theme-preview-mock')[1].style.getPropertyValue('--m3-primary')).toBe(
                '#00639b',
            ),
        );
        await user.click(screen.getByRole('button', { name: 'card.edit.cancel' }));
        await waitFor(() => expect(screen.queryByTestId('theme-editor-dialog')).not.toBeInTheDocument());

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await screen.findByTestId('theme-editor-dialog');

        expect(screen.getByRole('radio', { name: 'theme.builder.presets.caritasRed' })).toBeChecked();
        screen
            .getAllByTestId('theme-preview-mock')
            .forEach((mock) => expect(mock.style.getPropertyValue('--m3-primary')).not.toBe('#00639b'));
    });

    // Review on Admin#1764: an editor opened for tenant 1 must not survive a route change to tenant 2,
    // or its draft would be saved to tenant 2.
    it('closes the editor when the tenant changes while it is open', async () => {
        const user = userEvent.setup();
        const { rerender } = render(<ThemeBuilder tenantId="1" />);
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await screen.findByTestId('theme-editor-dialog');

        rerender(<ThemeBuilder tenantId="2" />);

        await waitFor(() => expect(screen.queryByTestId('theme-editor-dialog')).not.toBeInTheDocument());
    });

    // Review on Admin#1764: coming back to tenant 1 (browser back) must not reopen the editor by itself.
    it('stays closed when the route comes back to the first tenant', async () => {
        const user = userEvent.setup();
        const { rerender } = render(<ThemeBuilder tenantId="1" />);
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await screen.findByTestId('theme-editor-dialog');

        rerender(<ThemeBuilder tenantId="2" />);
        await waitFor(() => expect(screen.queryByTestId('theme-editor-dialog')).not.toBeInTheDocument());
        rerender(<ThemeBuilder tenantId="1" />);

        expect(screen.queryByTestId('theme-editor-dialog')).not.toBeInTheDocument();
    });

    it('saves seeds including signal', async () => {
        mutateSpy.mockClear();
        render(<ThemeBuilder tenantId="1" />);
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));

        const dialog = await waitFor(() => {
            const modal = document.querySelector('.ant-modal-content');
            expect(modal).toBeTruthy();
            return modal as HTMLElement;
        });

        fireEvent.click(within(dialog).getByText('card.edit.save'));
        await waitFor(() => expect(mutateSpy).toHaveBeenCalledTimes(1));
        expect(mutateSpy.mock.calls[0][0]).toEqual({
            theming: {
                primaryColor: '#a5000a',
                accent: '#ffe2de',
                signal: '#b1005e',
            },
        });
    });
});

describe('ThemeBuilder while a save is running', () => {
    const openAndSave = async () => {
        mutateSpy.mockClear();
        const view = render(<ThemeBuilder tenantId="1" />);
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(await screen.findByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(mutateSpy).toHaveBeenCalledTimes(1));
        return view;
    };

    it('blocks edits and shows the save as busy', async () => {
        const { rerender } = await openAndSave();
        try {
            saving.pending = true;
            rerender(<ThemeBuilder tenantId="1" />);
            const dialog = screen.getByTestId('theme-editor-dialog');
            expect(dialog.querySelector('[inert]')).not.toBeNull();
            expect(within(dialog).getByRole('button', { name: /card\.edit\.save/ })).toBeDisabled();
        } finally {
            saving.pending = false;
        }
    });

    it('does not close the editor of another tenant', async () => {
        const { rerender } = await openAndSave();
        const { onSuccess } = mutateSpy.mock.calls[0][1];
        rerender(<ThemeBuilder tenantId="2" />);
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        await screen.findByTestId('theme-editor-dialog');

        act(() => onSuccess());

        expect(screen.getByTestId('theme-editor-dialog')).toBeInTheDocument();
    });
});

describe('ThemeBuilder colour summary (#1374)', () => {
    it('shows the hex code and a contrast badge for every colour, main colour included', () => {
        const { container } = render(<ThemeBuilder tenantId="1" />);

        expect(screen.getByText('#A5000A')).toBeInTheDocument();
        expect(screen.getByText('#FFE2DE')).toBeInTheDocument();
        expect(screen.getByText('#B1005E')).toBeInTheDocument();
        expect(container.querySelectorAll('[data-contrast-level]')).toHaveLength(3);
        // All three seeds reach 4.5 : 1 against the text drawn on them.
        expect(screen.queryByText('theme.contrast.notice')).not.toBeInTheDocument();
    });
});

describe('ThemeBuilder colour purposes (#1374)', () => {
    it('names each colour and says in one line what it is used for', () => {
        render(<ThemeBuilder tenantId="1" />);

        ['accentDark', 'accentLight', 'signal'].forEach((role) => {
            expect(screen.getByText(`theme.builder.purpose.${role}`)).toBeInTheDocument();
        });
        expect(screen.getByText('theme.builder.signalColor')).toBeInTheDocument();
    });
});

describe('ThemeEditorModal presets (#1374)', () => {
    const renderEditor = (props: Partial<React.ComponentProps<typeof ThemeEditorModal>> = {}) =>
        render(
            <ThemeEditorModal
                open
                initialValues={usableInitialValues}
                storedSeeds={{ accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#b1005e' }}
                locks={locks}
                onCancel={() => undefined}
                onSubmit={() => undefined}
                {...props}
            />,
        );

    it('starts on Caritas-Rot without a warning for the shipped colours', () => {
        renderEditor();

        expect(screen.getByRole('radio', { name: 'theme.builder.presets.caritasRed' })).toBeChecked();
        expect(screen.queryByText('theme.builder.signalTooClose')).not.toBeInTheDocument();
        ['accentDark', 'accentLight', 'signal'].forEach((role) => {
            expect(screen.getByText(`theme.builder.purpose.${role}`)).toBeInTheDocument();
        });
    });

    it('sets only the dark accent when a preset is tapped', async () => {
        const user = userEvent.setup({ delay: null });
        const onSubmit = vi.fn();
        renderEditor({ onSubmit });

        await user.click(screen.getByRole('radio', { name: 'theme.builder.presets.blue' }));
        expect(screen.getByText('HEX #00639B')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0]).toEqual({
            theming: { primaryColor: '#00639b', accent: '#ffe2de', signal: '#b1005e' },
        });
    });

    it('clears the unusable-colour error when a preset replaces the own colour', async () => {
        const user = userEvent.setup({ delay: null });
        const onSubmit = vi.fn();
        renderEditor({
            onSubmit,
            initialValues: unusableInitialValues,
            storedSeeds: { accentDark: '#000000', accentLight: '#ffe2de', signal: '#b1005e' },
        });

        expect(screen.getByTestId('preset-status')).toHaveTextContent('theme.builder.presets.custom · #000000');
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        expect((await screen.findAllByText('theme.builder.seedUnusable')).length).toBeGreaterThan(0);

        await user.click(screen.getByRole('radio', { name: 'theme.builder.presets.orange' }));
        await waitFor(() => expect(screen.queryByText('theme.builder.seedUnusable')).not.toBeInTheDocument());

        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0].theming.primaryColor).toBe('#c25e00');
    });

    it('locks the presets together with the dark accent', () => {
        renderEditor({ locks: { accentDark: true, accentLight: false, signal: false } });

        screen.getAllByRole('radio').forEach((radio) => expect(radio).toBeDisabled());
    });
});

describe('ThemeEditorModal as the standard dialog (ORISO-Frontend#2926)', () => {
    const renderStandard = (onSubmit = vi.fn(), onCancel = vi.fn()) => {
        render(
            <ThemeEditorModal
                open
                initialValues={{ theming: { primaryColor: '#A5000A', accent: '#F2DEDC', signal: '#B3261E' } }}
                storedSeeds={{ accentDark: '#A5000A', accentLight: '#F2DEDC', signal: '#B3261E' }}
                locks={{ accentDark: false, accentLight: false, signal: false }}
                onCancel={onCancel}
                onSubmit={onSubmit}
            />,
        );
        return { onSubmit, onCancel };
    };

    it('uses the shared dialog wrapper with title, description and Abbrechen before Speichern', () => {
        renderStandard();
        const wrapper = screen.getByTestId('theme-editor-dialog');
        const dialog = within(wrapper).getByRole('dialog');
        expect(within(dialog).getByText('settings.colors')).toBeInTheDocument();
        expect(within(dialog).getByText('settings.colors.howto')).toBeInTheDocument();
        const actions = within(dialog)
            .getAllByRole('button')
            .map((button) => button.textContent)
            .filter((text) => text === 'card.edit.cancel' || text === 'card.edit.save');
        expect(actions).toEqual(['card.edit.cancel', 'card.edit.save']);
    });

    it('saves from the dialog footer', async () => {
        const user = userEvent.setup();
        const { onSubmit } = renderStandard();
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0].theming.primaryColor.toUpperCase()).toBe('#A5000A');
    });

    // Review on the 1080px dialog: a stray click next to it must not throw away three edited colours.
    it('keeps the draft when the backdrop is clicked', async () => {
        const { onCancel } = renderStandard();
        const wrap = screen.getByTestId('theme-editor-dialog');
        fireEvent.mouseDown(wrap);
        fireEvent.mouseUp(wrap);
        fireEvent.click(wrap);
        expect(onCancel).not.toHaveBeenCalled();
    });

    // Positive control for the test above: the same clicks do close a shared Modal that keeps the
    // default maskClosable, so the test above fails if the dialog stops ignoring them.
    it('the same backdrop clicks close a dialog that allows it', () => {
        const onClose = vi.fn();
        render(
            <Modal open titleKey="settings.colors" onClose={onClose} wrapperTestId="closable-dialog">
                <p>content</p>
            </Modal>,
        );
        const wrap = screen.getByTestId('closable-dialog');
        fireEvent.mouseDown(wrap);
        fireEvent.mouseUp(wrap);
        fireEvent.click(wrap);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('still saves with Enter in a colour field', async () => {
        const user = userEvent.setup();
        const { onSubmit } = renderStandard();
        await user.click(screen.getByRole('button', { name: 'theme.builder.accentDarkColor *' }));
        const field = screen.getByRole('textbox', { name: 'colorSelector.hexInput' });
        await user.click(field);
        await user.keyboard('{Enter}');
        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    });

    it('keeps the draft when the parent re-renders with equal initial values', async () => {
        const props = {
            open: true,
            storedSeeds: { accentDark: '#A5000A' },
            locks: { accentDark: false, accentLight: false, signal: false },
            onCancel: vi.fn(),
            onSubmit: vi.fn(),
        };
        const { rerender } = render(
            <ThemeEditorModal {...props} initialValues={{ theming: { primaryColor: '#A5000A' } }} />,
        );
        const user = userEvent.setup();
        await user.click(screen.getByRole('radio', { name: 'theme.builder.presets.blue' }));
        expect(screen.getByRole('radio', { name: 'theme.builder.presets.blue' })).toBeChecked();

        rerender(<ThemeEditorModal {...props} initialValues={{ theming: { primaryColor: '#A5000A' } }} />);

        expect(screen.getByRole('radio', { name: 'theme.builder.presets.blue' })).toBeChecked();
    });

    // Review on Admin#1764: a background refetch that changes the stored colour keeps the admin's draft.
    it('keeps the draft when a refetch changes the stored colours', async () => {
        const props = {
            open: true,
            locks: { accentDark: false, accentLight: false, signal: false },
            onCancel: vi.fn(),
            onSubmit: vi.fn(),
        };
        const { rerender } = render(
            <ThemeEditorModal
                {...props}
                storedSeeds={{ accentDark: '#A5000A' }}
                initialValues={{ theming: { primaryColor: '#A5000A' } }}
            />,
        );
        const user = userEvent.setup();
        await user.click(screen.getByRole('radio', { name: 'theme.builder.presets.blue' }));

        rerender(
            <ThemeEditorModal
                {...props}
                storedSeeds={{ accentDark: '#2e7d32' }}
                initialValues={{ theming: { primaryColor: '#2e7d32' } }}
            />,
        );

        expect(screen.getByRole('radio', { name: 'theme.builder.presets.blue' })).toBeChecked();
        // The colour field still holds the draft …
        await user.click(screen.getByRole('button', { name: 'theme.builder.accentDarkColor *' }));
        expect(screen.getByRole('textbox', { name: 'colorSelector.hexInput' })).toHaveValue('#00639b');
        const [currentMock, draftMock] = screen.getAllByTestId('theme-preview-mock');
        // … the draft phone stays blue, and the current phone shows the refetched green.
        await waitFor(() => expect(draftMock.style.getPropertyValue('--m3-primary')).toBe('#00639b'));
        expect(currentMock.style.getPropertyValue('--m3-primary')).toBe(
            computeOrisoPalette({ accentDark: '#2e7d32' }).tokens['--m3-primary'],
        );
        expect(currentMock.style.getPropertyValue('--m3-primary')).not.toBe('#00639b');
    });

    it('still closes with Escape', () => {
        const { onCancel } = renderStandard();
        // rc-dialog listens for Escape on its wrapper (as in Modal.test.tsx).
        fireEvent.keyDown(screen.getByTestId('theme-editor-dialog'), { key: 'Escape', keyCode: 27 });
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('cancels from the dialog footer without saving', async () => {
        const user = userEvent.setup();
        const { onSubmit, onCancel } = renderStandard();
        await user.click(screen.getByRole('button', { name: 'card.edit.cancel' }));
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onSubmit).not.toHaveBeenCalled();
    });
});

describe('ThemeEditorModal', () => {
    it('shows a contrast badge next to each colour field and a notice for a weak colour', () => {
        render(
            <ThemeEditorModal
                open
                initialValues={{ theming: { primaryColor: '#a5000a', accent: '#ffe2de', signal: '#808080' } }}
                storedSeeds={{ accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#808080' }}
                locks={locks}
                onCancel={() => undefined}
                onSubmit={() => undefined}
            />,
        );

        const dialog = screen.getByRole('dialog');
        const levels = [...dialog.querySelectorAll('.colorSelector [data-contrast-level]')].map((badge) =>
            badge.getAttribute('data-contrast-level'),
        );
        expect(levels).toEqual(['AAA', 'AAA', 'fail']);
        expect(within(dialog).getByRole('status')).toHaveTextContent('theme.contrast.notice');
    });

    it('opens without deprecated lifecycle warnings', () => {
        const error = vi.spyOn(console, 'error');
        try {
            render(
                <ThemeEditorModal
                    open
                    initialValues={usableInitialValues}
                    storedSeeds={{ accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#b1005e' }}
                    locks={locks}
                    onCancel={() => undefined}
                    onSubmit={() => undefined}
                />,
            );
            expect(screen.getByRole('dialog')).toBeInTheDocument();
            expect(error).not.toHaveBeenCalled();
        } finally {
            error.mockRestore();
        }
    });
    it('tells the admin at save time when the seed cannot yield a palette', async () => {
        const user = userEvent.setup({ delay: null });
        const onSubmit = vi.fn();

        render(
            <ThemeEditorModal
                open
                initialValues={unusableInitialValues}
                storedSeeds={{ accentDark: '#000000', accentLight: '#ffe2de', signal: '#b1005e' }}
                locks={locks}
                onCancel={() => undefined}
                onSubmit={onSubmit}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));

        // Field error + dialog notice both use the same key.
        expect((await screen.findAllByText('theme.builder.seedUnusable')).length).toBeGreaterThan(0);
        // The notice explains why the save was refused, so it is announced (the old Alert did).
        expect(document.querySelector('[role="alert"][class*="tooPaleAlert"]')).toHaveTextContent(
            'theme.builder.seedUnusable',
        );
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('saves a chromatic brand seed', async () => {
        const user = userEvent.setup({ delay: null });
        const onSubmit = vi.fn();

        render(
            <ThemeEditorModal
                open
                initialValues={usableInitialValues}
                storedSeeds={{ accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#b1005e' }}
                locks={locks}
                onCancel={() => undefined}
                onSubmit={onSubmit}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledTimes(1);
        });
        expect(screen.queryByText('theme.builder.seedUnusable')).not.toBeInTheDocument();
    });
});
