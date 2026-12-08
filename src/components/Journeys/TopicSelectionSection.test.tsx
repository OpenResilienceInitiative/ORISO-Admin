import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { standardJourney, type JourneyStep, type RegistrationEntry } from './journey';
import { RegistrationEntryContext } from './RegistrationEntryContext';
import { StepDialog } from './StepDialog';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'de' } }),
}));

const topicStep = standardJourney('AGENCY_COUNSELLING', 'a', 1).phases.departure.find(
    (step) => step.core === 'topic',
) as JourneyStep;
const topicsAddon: JourneyStep = { id: 'more', kind: 'addon', addon: 'topics', title: {}, description: {} };
const FIELDS = ['topicsTitle', 'topicsDescription', 'mainTitle', 'mainDescription'];

const open = (entry: RegistrationEntry, step = topicStep) => {
    const onChange = vi.fn();
    const onApply = vi.fn();
    render(
        <RegistrationEntryContext.Provider value={{ entry, onChange }}>
            <StepDialog step={step} phase="departure" onApply={onApply} onClose={vi.fn()} />
        </RegistrationEntryContext.Provider>,
    );
    const apply = () => fireEvent.click(screen.getByRole('button', { name: 'journeys.action.apply' }));
    return { onChange, onApply, apply };
};

const section = () => screen.getByTestId('journey-topic-selection');
const severalSwitch = () => within(section()).getByRole('switch', { name: 'journeys.topicSelection.multiple' });
const iconsSwitch = () => within(section()).getByRole('switch', { name: 'journeys.topicSelection.icons' });
const shownFields = () => FIELDS.filter((key) => screen.queryByTestId(`journey-topic-selection-${key}`));

describe('"Themenauswahl" in the step "Thema wählen" (ADR-040)', () => {
    afterEach(cleanup);

    it('switched on shows the four questions, switched off hides them', () => {
        open({ topicSelection: 'single' });
        expect(within(section()).getByText('journeys.topicSelection.everyJourney')).toBeInTheDocument();
        expect(shownFields()).toEqual([]);

        fireEvent.click(severalSwitch());
        expect(shownFields()).toEqual(FIELDS);

        fireEvent.click(severalSwitch());
        expect(shownFields()).toEqual([]);
    });

    it('hands the entry on only when it changed', () => {
        const unchanged = open({ topicSelection: 'single' });
        fireEvent.click(severalSwitch());
        fireEvent.click(severalSwitch());
        unchanged.apply();
        expect(unchanged.onApply).toHaveBeenCalled();
        expect(unchanged.onChange).not.toHaveBeenCalled();
        cleanup();

        const changed = open({ topicSelection: 'single' });
        fireEvent.click(severalSwitch());
        fireEvent.change(within(screen.getByTestId('journey-topic-selection-topicsTitle')).getByRole('textbox'), {
            target: { value: 'Welche Probleme liegen vor?' },
        });
        changed.apply();
        expect(changed.onChange).toHaveBeenCalledWith({
            topicSelection: 'multiple',
            topicsTitle: { de: 'Welche Probleme liegen vor?' },
        });
    });

    it('shows the topic pictures by default and saves "hide" when switched off, with either selection', () => {
        const hidden = open({ topicSelection: 'single' });
        expect(iconsSwitch()).toBeChecked();
        fireEvent.click(iconsSwitch());
        expect(iconsSwitch()).not.toBeChecked();
        hidden.apply();
        expect(hidden.onChange).toHaveBeenCalledWith({ topicSelection: 'single', topicIcons: 'hide' });
        cleanup();

        const shown = open({ topicSelection: 'multiple', topicIcons: 'hide' });
        expect(iconsSwitch()).not.toBeChecked();
        fireEvent.click(iconsSwitch());
        expect(iconsSwitch()).toBeChecked();
        shown.apply();
        expect(shown.onChange).toHaveBeenCalledWith({ topicSelection: 'multiple' });
    });

    it('warns over the screen limit and refuses what the server would refuse', () => {
        const { onApply, apply } = open({ topicSelection: 'multiple' });
        const field = screen.getByTestId('journey-topic-selection-mainTitle');
        fireEvent.change(within(field).getByRole('textbox'), { target: { value: 'x'.repeat(41) } });
        expect(field).toHaveAttribute('data-length', 'over');
        fireEvent.change(within(field).getByRole('textbox'), { target: { value: 'x'.repeat(501) } });
        apply();
        expect(onApply).not.toHaveBeenCalled();
    });

    it('is not offered outside the platform or in other steps', () => {
        render(<StepDialog step={topicStep} phase="departure" onApply={vi.fn()} onClose={vi.fn()} />);
        expect(screen.queryByTestId('journey-topic-selection')).not.toBeInTheDocument();
        cleanup();
        open({ topicSelection: 'multiple' }, topicsAddon);
        expect(screen.queryByTestId('journey-topic-selection')).not.toBeInTheDocument();
    });

    it('says a "Weitere Themen" step is skipped while several topics are asked', () => {
        open({ topicSelection: 'multiple' }, topicsAddon);
        expect(screen.getByTestId('journey-topics-addon-skipped')).toBeInTheDocument();
        cleanup();
        open({ topicSelection: 'single' }, topicsAddon);
        expect(screen.queryByTestId('journey-topics-addon-skipped')).not.toBeInTheDocument();
    });
});
