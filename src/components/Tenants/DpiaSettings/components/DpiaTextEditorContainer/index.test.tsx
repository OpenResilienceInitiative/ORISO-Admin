import React from 'react';
import { describe, expect, it, vi } from 'vite-plus/test';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DpiaTextEditorContainer } from './index';
import type { DpiaTextDocument, DpiaTextGateway } from '../../api/dpiaTextGateway';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

// Same lightweight M3RichTextEditor stub DpiaTextEditor.test.tsx uses: TipTap is heavy and
// irrelevant here, only the save/publish wiring matters for these tests.
vi.mock('../../../../FormPluginEditor/M3RichTextEditor', () => ({
    M3RichTextEditor: ({
        value,
        onChange,
        onSaveDraft,
        topicSlot,
        helpSlot,
        belowSlot,
    }: {
        value?: string;
        onChange?: (html: string) => void;
        onSaveDraft?: (html: string) => void;
        topicSlot?: React.ReactNode;
        helpSlot?: React.ReactNode;
        belowSlot?: React.ReactNode;
    }) => {
        // Each 'edit' click produces DISTINCT content (edited-1, edited-2, ...) instead of a
        // fixed string, so a test can prove a queued save carries the LATEST edit rather than
        // merely re-sending whatever the first call happened to capture.
        const editCount = React.useRef(0);
        return (
            <div data-testid="editor" data-value={value}>
                {topicSlot}
                {helpSlot}
                {onChange && (
                    <button
                        type="button"
                        onClick={() => {
                            editCount.current += 1;
                            onChange(`<p>edited-${editCount.current}</p>`);
                        }}
                    >
                        edit
                    </button>
                )}
                {onSaveDraft && (
                    <button type="button" onClick={() => onSaveDraft(value)}>
                        saveDraft
                    </button>
                )}
                {belowSlot}
            </div>
        );
    },
}));

/** A gateway whose `save` resolves only when the test releases that call. */
const createControllableGateway = () => {
    const releasers: Array<(doc: DpiaTextDocument) => void> = [];
    const savedTexts: Array<Record<string, string>> = [];
    const gateway: DpiaTextGateway = {
        load: async () => ({ texts: { governance: '<p>stored</p>' }, statusBySection: {} }),
        save: (texts) =>
            new Promise((resolve) => {
                savedTexts.push(texts);
                releasers.push(resolve);
            }),
    };
    return {
        gateway,
        releaseSave: (callIndex: number, doc: DpiaTextDocument) => releasers[callIndex](doc),
        savedTexts,
    };
};

describe('DpiaTextEditorContainer saving', () => {
    it('serializes overlapping saves and sends the latest content in the follow-up', async () => {
        const user = userEvent.setup();
        const { gateway, releaseSave, savedTexts } = createControllableGateway();
        render(<DpiaTextEditorContainer gateway={gateway} />);
        await screen.findByTestId('editor');

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'saveDraft' }));
        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.click(screen.getByRole('button', { name: 'saveDraft' }));
        expect(savedTexts).toHaveLength(1);

        releaseSave(0, { texts: { governance: '<p>FIRST-RESULT</p>' }, statusBySection: {} });
        await waitFor(() => expect(savedTexts).toHaveLength(2));
        expect(savedTexts[1].governance).toBe('<p>edited-2</p>');
        expect(screen.getByTestId('editor')).not.toHaveAttribute('data-value', '<p>FIRST-RESULT</p>');
    });

    it('shows the stored, server-sanitized text after a save and no longer counts it as unsaved', async () => {
        const user = userEvent.setup();
        const { gateway, releaseSave } = createControllableGateway();
        render(<DpiaTextEditorContainer gateway={gateway} />);
        await screen.findByTestId('editor');

        await user.click(screen.getByRole('button', { name: 'edit' }));
        expect(screen.getByText('dpia.editor.status.unsaved')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'saveDraft' }));
        releaseSave(0, { texts: { governance: '<p>sanitized</p>' }, statusBySection: {} });

        await waitFor(() => expect(screen.getByTestId('editor')).toHaveAttribute('data-value', '<p>sanitized</p>'));
        expect(screen.queryByText('dpia.editor.status.unsaved')).not.toBeInTheDocument();
    });

    it('blocks the chapter selector while a save is in flight, so its in-progress text cannot be discarded mid-save', async () => {
        const user = userEvent.setup();
        const { gateway, releaseSave } = createControllableGateway();

        render(<DpiaTextEditorContainer gateway={gateway} />);

        await screen.findByTestId('editor');
        const chapterSelect = screen.getByRole('button', { name: /dpia\.sections\.choose/ });
        expect(chapterSelect).toBeEnabled();

        await user.click(screen.getByRole('button', { name: 'saveDraft' }));
        // A save's payload is fixed the moment it fires; switching chapters (and discarding
        // whatever the guard would otherwise offer to drop) cannot stop it from being persisted,
        // so the switch itself is blocked until the save settles.
        expect(chapterSelect).toBeDisabled();

        releaseSave(0, { texts: { governance: '<p>saved</p>' }, statusBySection: {} });
        await waitFor(() => expect(chapterSelect).toBeEnabled());
    });
});
