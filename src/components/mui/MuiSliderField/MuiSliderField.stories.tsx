import type { Meta, StoryObj } from '@storybook/react-vite';
import { Form } from 'antd';
// eslint-disable-next-line import/no-unresolved -- Storybook's exports map resolves for TypeScript and Vite.
import { expect, userEvent, within } from 'storybook/test';
import { MuiSliderField } from './index';

const meta = {
    title: 'Molecules/MuiSliderField',
    component: MuiSliderField,
    parameters: { layout: 'padded' },
    decorators: [
        (Story, { parameters }) => (
            <Form style={{ maxWidth: 360 }} initialValues={parameters.formInitialValues ?? { ageRange: [18, 65] }}>
                <Story />
            </Form>
        ),
    ],
    args: {
        name: 'ageRange',
        label: 'Altersspanne',
        min: 0,
        max: 100,
    },
} satisfies Meta<typeof MuiSliderField>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Range slider bound to an antd Form field, with min/max marks and always-on tooltips. */
export const Default: Story = {
    play: async ({ canvasElement }) => {
        const controls = within(canvasElement);
        const lowerLimit = controls.getByRole('slider', { name: 'Altersspanne min' });
        const upperLimit = controls.getByRole('slider', { name: 'Altersspanne max' });
        await userEvent.tab();
        await expect(lowerLimit).toHaveFocus();
        await userEvent.tab();
        await expect(upperLimit).toHaveFocus();
        upperLimit.blur();
    },
};

/** With an optional help text below the label. */
export const WithHelp: Story = {
    args: { help: 'Wählen Sie die Zielgruppe für dieses Angebot.' },
};

const formatWarmth = (value: number) => {
    if (value > 0) return `+${value}`;
    return value < 0 ? `\u2212${Math.abs(value)}` : '0';
};

const singleValueArgs = {
    name: 'greyWarmth',
    label: 'Grautonwärme',
    min: -12,
    max: 12,
    step: 1,
    range: false,
    emptyValue: 0,
    marks: [
        { value: -12, label: 'Kühl' },
        { value: 0, label: 'Neutral' },
        { value: 12, label: 'Warm' },
    ],
    valueLabelFormat: formatWarmth,
};

/** One thumb and a number value (`range={false}`), with labelled marks and a signed value label. */
export const SingleValue: Story = {
    args: singleValueArgs,
    parameters: { formInitialValues: { greyWarmth: 4 } },
    play: async ({ canvas, canvasElement, userEvent: user }) => {
        const thumb = canvas.getByRole('slider', { name: 'Grautonwärme' });
        await expect(canvas.getAllByRole('slider')).toHaveLength(1);
        // A centred scale: no filled track and no dots at the marks.
        await expect(canvasElement.querySelector('.MuiSlider-root')).toHaveClass('MuiSlider-trackFalse');
        canvasElement.querySelectorAll('.MuiSlider-mark').forEach((mark) => {
            expect(getComputedStyle(mark).display).toBe('none');
        });
        await expect(thumb).toHaveAttribute('aria-valuetext', '+4');
        await user.tab();
        await expect(thumb).toHaveFocus();
        await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
        await expect(thumb).toHaveAttribute('aria-valuetext', '\u22121');
        thumb.blur();
    },
};

/** An empty single value sits at `emptyValue` (here neutral 0) until it is moved. */
export const SingleValueEmpty: Story = {
    args: singleValueArgs,
    parameters: { formInitialValues: { greyWarmth: null } },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('slider', { name: 'Grautonwärme' })).toHaveAttribute('aria-valuetext', '0');
    },
};

export const SingleValueDisabled: Story = {
    args: { ...singleValueArgs, disabled: true },
    parameters: { formInitialValues: { greyWarmth: -6 } },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('slider', { name: 'Grautonwärme' })).toBeDisabled();
    },
};

export const SingleValueDark: Story = {
    args: singleValueArgs,
    globals: { scheme: 'dark' },
    parameters: { formInitialValues: { greyWarmth: -8 } },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('slider', { name: 'Grautonwärme' })).toHaveAttribute('aria-valuetext', '\u22128');
    },
};

export const RangeDark: Story = {
    globals: { scheme: 'dark' },
};
