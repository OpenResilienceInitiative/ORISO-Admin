import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ALL_DEPARTMENTS, DepartmentSelect } from './index';

/** Wrapper that owns the selection so switching is interactive. */
const StatefulDepartmentSelect = (args: ComponentProps<typeof DepartmentSelect>) => {
    const [value, setValue] = useState(args.value);
    return <DepartmentSelect {...args} value={value} onChange={setValue} />;
};

const meta = {
    title: 'Settings/Beratungsstellen/Rechtliches/DepartmentSelect',
    id: 'molecules-legal-departmentselect',
    component: DepartmentSelect,
    parameters: { layout: 'padded' },
    args: {
        departments: [
            { id: 3, name: 'Schuldnerberatung', hasOwnText: false },
            { id: 4, name: 'Schwangerschaftsberatung', hasOwnText: true },
        ],
        value: ALL_DEPARTMENTS,
        onChange: () => {},
    },
    render: (args) => <StatefulDepartmentSelect {...args} />,
} satisfies Meta<typeof DepartmentSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Two Fachbereiche, one with its own published text (marked "eigener Text"). */
export const Default: Story = {};

/**
 * A pending agency-wide draft adopted from a template "for all Fachbereiche" (#1724): the
 * Fachbereich whose own text it will replace is marked "eigener Text – wird ersetzt".
 */
export const ReplacedOnPublish: Story = {
    args: { replacedOnPublish: [4] },
};

/**
 * One Fachbereich: normally the switcher shows only that Fachbereich. With an agency-wide draft
 * pending, "Alle Fachbereiche" stays offered so the draft is reachable after a reload (#1724).
 */
export const SingleDepartmentWithAgencyDraft: Story = {
    args: {
        departments: [{ id: 4, name: 'Schwangerschaftsberatung', hasOwnText: true }],
        offerAll: true,
        replacedOnPublish: [4],
    },
};

/** Switching is blocked while a save or publish is in flight. */
export const Disabled: Story = {
    args: { disabled: true },
};
