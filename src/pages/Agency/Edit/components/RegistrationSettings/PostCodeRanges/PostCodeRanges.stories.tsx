import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook's subpath export
import { expect, fn, waitFor } from 'storybook/test';
import i18n from '../../../../../../i18n';
import { CardEditable } from '../../../../../../components/CardEditable';
import { contrastRatio } from '../../../../../../utils/contrastRatio';
import { PostCodeArea } from '.';

/**
 * ORISO-Admin#1208: the postcode area of a counselling centre ("Für welches Gebiet ist die
 * Beratungsstelle sichtbar in der Registrierung?"). Rebuilt from ORISO components
 * (MuiRadioGroupField, MuiFormField, IconButton, M3Button) and scheme tokens only, so it
 * follows light, dark and the contrast levels instead of a fixed light-grey box.
 */
interface HarnessProps {
    postCodeRangesActive: boolean;
    postCodes: { from: string; until: string }[];
    editMode: boolean;
    onSave: (data: unknown) => void;
}

const Harness = ({ postCodeRangesActive, postCodes, editMode, onSave }: HarnessProps) => (
    <CardEditable
        titleKey="agency.form.registrationSettings.title"
        variant="dialog"
        editButtonPlacement="footer"
        editMode={editMode}
        initialValues={{ postCodeRangesActive, postCodes }}
        onSave={(data) => onSave(data)}
    >
        <PostCodeArea />
    </CardEditable>
);

const meta = {
    component: Harness,
    args: {
        postCodeRangesActive: true,
        postCodes: [
            { from: '10115', until: '10179' },
            { from: '10965', until: '10965' },
        ],
        editMode: true,
        onSave: fn(),
    },
    beforeEach: async () => {
        const previous = i18n.language;
        await i18n.changeLanguage('de');
        return async () => {
            await i18n.changeLanguage(previous);
        };
    },
} satisfies Meta<typeof Harness>;
export default meta;
type Story = StoryObj<typeof meta>;

const rows = (canvasElement: HTMLElement) => canvasElement.querySelectorAll('[data-testid="postcode-range-row"]');

/** Parses `rgb(r, g, b)` / `rgba(...)` from getComputedStyle into `#rrggbb`. */
const toHex = (cssColour: string) => {
    const [r, g, b] = (cssColour.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']).slice(0, 3).map(Number);
    return `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;
};

/** Every text in the range block must be readable on the block's own surface. */
const expectReadable = async (canvasElement: HTMLElement, minimum: number) => {
    const group = canvasElement.querySelector<HTMLElement>('[role="group"]');
    await expect(group).not.toBeNull();
    const surface = toHex(getComputedStyle(group!).backgroundColor);
    const inks = [
        group!.querySelector('p'),
        ...group!.querySelectorAll('label'),
        ...group!.querySelectorAll('input'),
        ...group!.querySelectorAll('button:not([aria-label])'),
    ].filter(Boolean) as HTMLElement[];
    await expect(inks.length).toBeGreaterThan(3);
    inks.forEach((element) => {
        const ratio = contrastRatio(toHex(getComputedStyle(element).color), surface);
        expect(ratio, `${element.tagName} "${element.textContent ?? ''}"`).toBeGreaterThanOrEqual(minimum);
    });
};

/** Two ranges, being edited: Von/Bis fields, a remove button per row, "+ WEITERE HINZUFÜGEN". */
export const Filled: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(await canvas.findByRole('group', { name: 'PLZ-Gebiete:' })).toBeVisible();
        await expect(rows(canvasElement)).toHaveLength(2);
        await expect(canvas.getAllByRole('textbox', { name: 'Von *' })[0]).toHaveValue('10115');
        await expect(canvas.getAllByRole('textbox', { name: 'Bis *' })[1]).toHaveValue('10965');
        await expect(canvas.getAllByRole('button', { name: 'PLZ-Bereich entfernen' })).toHaveLength(2);
        await expectReadable(canvasElement, 4.5);
    },
};

/** The saved centre, not being edited: the ranges are shown, nothing to add or remove. */
export const ReadOnly: Story = {
    args: { editMode: false },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('group', { name: 'PLZ-Gebiete:' })).toBeVisible();
        await expect(canvas.queryByRole('button', { name: 'PLZ-Bereich entfernen' })).not.toBeInTheDocument();
        await expect(canvas.queryByRole('button', { name: /WEITERE HINZUFÜGEN/ })).not.toBeInTheDocument();
    },
};

/** "PLZ-Gebiete definieren" with no range yet: only the add button. Adding one gives an empty row. */
export const Empty: Story = {
    args: { postCodes: [] },
    play: async ({ canvas, canvasElement, userEvent }) => {
        await expect(rows(canvasElement)).toHaveLength(0);
        await userEvent.click(await canvas.findByRole('button', { name: /WEITERE HINZUFÜGEN/ }));
        await expect(rows(canvasElement)).toHaveLength(1);
        await expect(canvas.getByRole('textbox', { name: 'Von *' })).toHaveValue('');
    },
};

/** Defined areas chosen but none entered: saving says why and stores nothing. */
export const EmptySave: Story = {
    args: { postCodes: [] },
    play: async ({ args, canvas, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: 'Speichern' }));
        const message = await canvas.findByText(
            'Fügen Sie mindestens einen Postleitzahlenbereich hinzu oder wählen Sie alle Postleitzahlen.',
        );
        // The line slides in; wait for the end of the animation.
        await waitFor(() => expect(message).toBeVisible());
        await expect(args.onSave).not.toHaveBeenCalled();
    },
};

/** Add a row, fill it, remove the first one, save: the form stores the same shape as before. */
export const AddAndRemove: Story = {
    args: { postCodes: [{ from: '10115', until: '10179' }] },
    play: async ({ args, canvas, canvasElement, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: /WEITERE HINZUFÜGEN/ }));
        await expect(rows(canvasElement)).toHaveLength(2);
        await userEvent.type(canvas.getAllByRole('textbox', { name: 'Von *' })[1], '20095');
        await userEvent.type(canvas.getAllByRole('textbox', { name: 'Bis *' })[1], '20099');
        await userEvent.click(canvas.getAllByRole('button', { name: 'PLZ-Bereich entfernen' })[0]);
        await expect(rows(canvasElement)).toHaveLength(1);
        await userEvent.click(canvas.getByRole('button', { name: 'Speichern' }));
        await waitFor(() =>
            expect(args.onSave).toHaveBeenCalledWith(
                expect.objectContaining({
                    postCodeRangesActive: true,
                    postCodes: [{ from: '20095', until: '20099' }],
                }),
            ),
        );
    },
};

/** Too short, letters, and "Von" after "Bis": each field says what is wrong, nothing is saved. */
export const ErrorState: Story = {
    name: 'Error',
    args: { postCodes: [{ from: '10115', until: '10179' }] },
    play: async ({ args, canvas, canvasElement, userEvent }) => {
        const from = await canvas.findByRole('textbox', { name: 'Von *' });
        const until = canvas.getByRole('textbox', { name: 'Bis *' });
        await userEvent.clear(from);
        await userEvent.type(from, '1055');
        await userEvent.click(canvas.getByRole('button', { name: 'Speichern' }));
        const fiveDigits = 'Die Postleitzahl muss aus 5 Ziffern bestehen.';
        await expect(await canvas.findByText(fiveDigits)).toBeVisible();
        await expect(from).toHaveAccessibleDescription(fiveDigits);

        await userEvent.clear(from);
        await userEvent.type(from, '20000');
        await userEvent.clear(until);
        await userEvent.type(until, '10000');
        await userEvent.click(canvas.getByRole('button', { name: 'Speichern' }));
        const order = '„Von“ darf nicht größer als „Bis“ sein.';
        await expect(await canvas.findByText(order)).toBeVisible();
        await expect(until).toHaveAccessibleDescription(order);
        await expect(args.onSave).not.toHaveBeenCalled();
        await expectReadable(canvasElement, 4.5);
    },
};

/** A centre with many ranges: rows stack, the block grows, nothing overlaps. */
export const ManyRows: Story = {
    args: {
        postCodes: Array.from({ length: 8 }, (_, index) => {
            const start = 10115 + index * 100;
            return { from: String(start), until: String(start + 64) };
        }),
    },
    play: async ({ canvasElement }) => {
        await expect(rows(canvasElement)).toHaveLength(8);
    },
};

/** "Für alle PLZ-Gebiete": no ranges. Choosing "PLZ-Gebiete definieren" brings them in, and back. */
export const AllPostcodes: Story = {
    name: 'Für alle PLZ-Gebiete',
    args: { postCodeRangesActive: false, postCodes: [{ from: '00000', until: '99999' }] },
    play: async ({ canvas, userEvent }) => {
        await expect(await canvas.findByRole('radio', { name: 'Für alle PLZ-Gebiete' })).toBeChecked();
        await expect(canvas.queryByRole('group', { name: 'PLZ-Gebiete:' })).not.toBeInTheDocument();
        await userEvent.click(canvas.getByRole('radio', { name: 'PLZ-Gebiete definieren' }));
        await expect(await canvas.findByRole('group', { name: 'PLZ-Gebiete:' })).toBeVisible();
        await userEvent.click(canvas.getByRole('radio', { name: 'Für alle PLZ-Gebiete' }));
        await waitFor(() => expect(canvas.queryByRole('group', { name: 'PLZ-Gebiete:' })).not.toBeInTheDocument());
    },
};

/** Frank's finding (30 Nov): in dark mode the block was a light-grey box with unreadable text. */
export const Dark: Story = {
    globals: { scheme: 'dark' },
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByRole('group', { name: 'PLZ-Gebiete:' });
        const surface = toHex(getComputedStyle(canvasElement.querySelector('[role="group"]')!).backgroundColor);
        // A dark surface, not the old fixed light grey.
        await expect(contrastRatio(surface, '#000000')).toBeLessThan(3);
        await expectReadable(canvasElement, 4.5);
    },
};

export const DarkError: Story = {
    ...ErrorState,
    name: 'Dark · Error',
    globals: { scheme: 'dark' },
};

export const DarkHighContrast: Story = {
    name: 'Dark · High contrast',
    globals: { scheme: 'dark', contrast: 'high' },
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByRole('group', { name: 'PLZ-Gebiete:' });
        await expectReadable(canvasElement, 7);
    },
};

export const LightHighContrast: Story = {
    name: 'Light · High contrast',
    globals: { contrast: 'high' },
    play: DarkHighContrast.play,
};

/** 390px phone: "Von" takes the full row, "Bis" and the remove button share the next. */
export const Phone: Story = {
    ...Filled,
    globals: { viewport: { value: 'phone', isRotated: false } },
};
