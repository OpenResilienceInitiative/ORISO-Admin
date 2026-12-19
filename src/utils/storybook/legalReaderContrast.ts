// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves in Storybook/Vite
import { expect, waitFor, within } from 'storybook/test';
import { toRgb } from '../contrastRatio';
import { illegibleInk, parseColour } from './legibleText';

export const LEGAL_CONTRAST_GLOBALS = {
    lightHigh: { scheme: 'light', contrast: 'high', seed: 'default' },
    darkHigh: { scheme: 'dark', contrast: 'high', seed: 'default' },
    blueDark: { scheme: 'dark', contrast: 'standard', seed: '#1565c0' },
    yellowDark: { scheme: 'dark', contrast: 'standard', seed: '#f9a825' },
};

const expectBackgroundToken = (element: HTMLElement, token: string) => {
    const style = getComputedStyle(element);
    const tokenValue = style.getPropertyValue(token).trim();
    expect(tokenValue, `Missing ${token}`).toBeTruthy();
    expect(parseColour(style.backgroundColor), `Background must match ${token}`).toEqual([...toRgb(tokenValue), 1]);
};

export const expectLegalEditorContrast = async (editor: HTMLElement) => {
    const editorSurface = within(editor).getByTestId('m3-editor-surface');
    // Let dialog opacity and colour transitions settle before evaluating the actual paints.
    await waitFor(
        () => {
            expect(illegibleInk(editor)).toEqual([]);
            expectBackgroundToken(editor, '--m3-surface-container-high');
            expectBackgroundToken(editorSurface, '--m3-surface-container-lowest');
        },
        { timeout: 3000 },
    );
};
