// @vitest-environment oriso-jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { AvatarSetPicker } from './index';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);

const value = { askers: 'geometry', counsellors: 'initials' } as const;

describe('AvatarSetPicker previews', () => {
    it('gives asker and counsellor tiles the same configured primary', () => {
        render(<AvatarSetPicker value={value} primaryColor="#0a7a3c" />);

        const tiles = screen.getAllByTestId('avatar-set-preview-tile');
        const root = tiles[0].closest('[data-avatar-preview-fill]') as HTMLElement;
        expect(root).toHaveAttribute('data-avatar-preview-fill', '#0a7a3c');
        expect(root.style.getPropertyValue('--avatar-preview-fill')).toBe('#0a7a3c');
        expect(root.style.getPropertyValue('--avatar-preview-ink')).toBe('#ffffff');
        expect(root).toContainElement(tiles[tiles.length - 1]);
    });

    it('sets no colour without a configured primary, so the neutral pair applies', () => {
        render(<AvatarSetPicker value={value} />);

        const tile = screen.getAllByTestId('avatar-set-preview-tile')[0];
        expect(tile.closest('[data-avatar-preview-fill]')).toBeNull();
    });
});
