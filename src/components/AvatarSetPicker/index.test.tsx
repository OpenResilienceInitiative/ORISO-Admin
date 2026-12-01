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
    it('gives counsellor tiles the configured primary', () => {
        render(<AvatarSetPicker value={value} primaryColor="#0a7a3c" />);

        const root = screen
            .getAllByTestId('avatar-set-preview-tile')[0]
            .closest('[data-avatar-preview-fill]') as HTMLElement;
        expect(root).toHaveAttribute('data-avatar-preview-fill', '#0a7a3c');
        expect(root.style.getPropertyValue('--avatar-preview-fill')).toBe('#0a7a3c');
        expect(root.style.getPropertyValue('--avatar-preview-ink')).toBe('#ffffff');
    });

    it('sets no counsellor colour without a configured primary, so the default primary token applies', () => {
        render(<AvatarSetPicker value={value} />);

        expect(screen.getAllByTestId('avatar-set-preview-tile')[0].closest('[data-avatar-preview-fill]')).toBeNull();
    });

    it('colours asker tiles from the app palette, several colours side by side', () => {
        render(<AvatarSetPicker value={value} primaryColor="#0a7a3c" />);

        const askerTiles = screen
            .getAllByTestId('avatar-set-preview-tile')
            .filter((tile) => tile.dataset.audience === 'askers');
        expect(askerTiles.length).toBeGreaterThan(1);
        expect(new Set(askerTiles.map((tile) => tile.style.backgroundColor)).size).toBe(askerTiles.length);
    });
});
