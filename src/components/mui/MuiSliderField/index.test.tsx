// @vitest-environment oriso-jsdom
/**
 * Single-value mode of MuiSliderField, rendered through its stories (their decorator supplies the
 * antd Form), next to the unchanged range mode.
 */
import { composeStories } from '@storybook/react-vite';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import * as stories from './MuiSliderField.stories';

vi.mock('react-i18next', () => {
    const t = (key?: string) => key ?? '';
    return { useTranslation: () => Object.assign([t, {}, true], { t }) };
});

const { Default, SingleValue, SingleValueEmpty, SingleValueDisabled } = composeStories(stories);

describe('MuiSliderField range (default)', () => {
    it('keeps two thumbs named min and max', () => {
        render(<Default />);
        expect(screen.getByRole('slider', { name: 'Altersspanne min' })).toHaveValue('18');
        expect(screen.getByRole('slider', { name: 'Altersspanne max' })).toHaveValue('65');
    });
});

describe('MuiSliderField single value', () => {
    it('renders one thumb named by the label and stores a moved value', () => {
        render(<SingleValue />);
        const thumb = screen.getByRole('slider', { name: 'Grautonwärme' });
        expect(screen.getAllByRole('slider')).toHaveLength(1);
        expect(thumb).toHaveValue('4');

        fireEvent.change(thumb, { target: { value: '-5' } });

        expect(thumb).toHaveAttribute('aria-valuenow', '-5');
        expect(thumb).toHaveAttribute('aria-valuetext', '−5');
    });

    it('shows an empty field at the given fallback', () => {
        render(<SingleValueEmpty />);
        expect(screen.getByRole('slider', { name: 'Grautonwärme' })).toHaveValue('0');
    });

    it('labels custom marks and formats the value text', () => {
        render(<SingleValue />);
        expect(screen.getByText('Kühl')).toBeInTheDocument();
        expect(screen.getByText('Neutral')).toBeInTheDocument();
        expect(screen.getByText('Warm')).toBeInTheDocument();
        expect(screen.getByRole('slider', { name: 'Grautonwärme' })).toHaveAttribute('aria-valuetext', '+4');
    });

    // A centred scale: no filled track from the left end.
    it('draws no filled track for a single value, as the range keeps it', () => {
        const { container, unmount } = render(<SingleValue />);
        expect(container.querySelector('.MuiSlider-root')).toHaveClass('MuiSlider-trackFalse');
        unmount();
        const range = render(<Default />);
        expect(range.container.querySelector('.MuiSlider-root')).not.toHaveClass('MuiSlider-trackFalse');
    });

    it('is disabled when asked', () => {
        render(<SingleValueDisabled />);
        expect(screen.getByRole('slider', { name: 'Grautonwärme' })).toBeDisabled();
    });
});
