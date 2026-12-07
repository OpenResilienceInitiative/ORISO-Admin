import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { TEXT_LIMITS } from '../../Journeys/journeyTextLimits';
import { JourneyPractice } from './JourneyPractice';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const copy = 'productTour.preview.journeyPractice';
const button = (name: string) => screen.getByRole('button', { name: `${copy}.${name}` });

it('previews the selected question with the edited text and retains it on returning', async () => {
    const user = userEvent.setup();
    render(<JourneyPractice />);
    await user.click(button('goals.step'));
    await user.clear(screen.getByRole('textbox'));
    expect(button('showPreview')).toBeDisabled();
    await user.type(screen.getByRole('textbox'), 'How can we help you today?');
    await user.click(button('showPreview'));
    expect(screen.getByRole('group', { name: 'How can we help you today?' })).toBeVisible();
    expect(screen.getByRole('heading', { name: `${copy}.askerView` })).toHaveFocus();
    const answer = screen.getByRole('radio', { name: `${copy}.goals.first` });
    await user.click(answer);
    expect(answer).toBeChecked();
    await user.click(button('back'));
    expect(screen.getByRole('textbox')).toHaveValue('How can we help you today?');
    await user.click(button('back'));
    await user.click(button('timing.step'));
    expect(screen.getByRole('textbox')).toHaveValue(`${copy}.timing.question`);
});

it('validates the plain question that the preview will show', async () => {
    const user = userEvent.setup();
    render(<JourneyPractice />);
    await user.click(button('goals.step'));
    const field = screen.getByRole('textbox');

    fireEvent.change(field, { target: { value: '<b>'.repeat(30) } });
    expect(button('showPreview')).toBeDisabled();

    const maxLengthQuestion = `${'a'.repeat(TEXT_LIMITS.question - 1)}?`;
    fireEvent.change(field, { target: { value: `<b>${maxLengthQuestion}x</b>` } });
    expect(button('showPreview')).toBeDisabled();

    fireEvent.change(field, { target: { value: `<b>${maxLengthQuestion}</b>` } });
    await user.click(button('showPreview'));
    expect(screen.getByRole('group', { name: maxLengthQuestion })).toBeVisible();

    await user.click(button('back'));
    expect(screen.getByRole('textbox')).toHaveValue(`<b>${maxLengthQuestion}</b>`);
});

it('skips and drops the example draft on unmount without writing any data', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const skip = vi.fn();
    const view = render(<JourneyPractice onSkip={skip} />);
    await user.click(button('goals.step'));
    await user.type(screen.getByRole('textbox'), 'Example text');
    await user.click(button('skip'));
    expect(skip).toHaveBeenCalledOnce();
    view.unmount();
    render(<JourneyPractice />);
    await user.click(button('goals.step'));
    expect(screen.getByRole('textbox')).toHaveValue(`${copy}.goals.question`);
    expect(fetch).not.toHaveBeenCalled();
    expect(xhr).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
});
