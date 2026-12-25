import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, userEvent, within } from 'storybook/test';
import { UserRole } from '../../../enums/UserRole';
import { setStoryAuth, withSeededAdminProviders } from '../../../utils/storybook/adminStoryDecorators';
import { StatisticsReaderEditOrAdd } from './index';

const READER = {
    id: 'sr-1',
    firstname: 'Sabine',
    lastname: 'Zahl',
    username: 'szahl',
    email: 'sabine.zahl@example.org',
};

const meta = {
    title: 'Organisms/Pages/Users/StatisticsReaderEdit',
    component: StatisticsReaderEditOrAdd,
    parameters: {
        layout: 'fullscreen',
        msw: {
            handlers: [
                http.get('*/service/useradmin/statisticsreaders/sr-1', () => HttpResponse.json({ _embedded: READER })),
            ],
        },
    },
    decorators: [
        (Story) => {
            // Only a platform admin may manage Statistik-Leser·innen (ORISO-UserService#1666).
            setStoryAuth([UserRole.AgencyAdmin, UserRole.TenantAdmin, UserRole.UserAdmin], 0);
            return withSeededAdminProviders(Story);
        },
    ],
} satisfies Meta<typeof StatisticsReaderEditOrAdd>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Create form: name, username and e-mail, plus the note about the password e-mail and 2FA. */
export const Create: Story = {
    render: () => (
        <Routes location="/admin/users/statistics-readers/add">
            <Route path="/admin/users/statistics-readers/:id" element={<StatisticsReaderEditOrAdd />} />
        </Routes>
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByText(/Zwei-Faktor-Authentifizierung|two-factor authentication/)).toBeVisible();
    },
};

/** An existing reader, read-only until "Bearbeiten". */
export const Existing: Story = {
    render: () => (
        <Routes location="/admin/users/statistics-readers/sr-1">
            <Route path="/admin/users/statistics-readers/:id" element={<StatisticsReaderEditOrAdd />} />
        </Routes>
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByRole('heading', { name: /Sabine Zahl/ })).toBeVisible();
    },
};

const submissions: unknown[] = [];

export const CreateAndSubmit: Story = {
    parameters: {
        route: '/admin/users/statistics-readers/add',
        msw: {
            handlers: [
                http.post('*/service/useradmin/statisticsreaders', async ({ request }) => {
                    submissions.push(await request.json());
                    return HttpResponse.json({ _embedded: READER }, { status: 201 });
                }),
            ],
        },
    },
    render: () => (
        <Routes>
            <Route path="/admin/users/statistics-readers/:id" element={<StatisticsReaderEditOrAdd />} />
            <Route path="/admin/users/statistics-readers" element={<h1>Statistics readers</h1>} />
        </Routes>
    ),
    play: async ({ canvasElement }) => {
        submissions.length = 0;
        const canvas = within(canvasElement);
        const save = await canvas.findByRole('button', { name: /Speichern|Save/i });
        await userEvent.type(canvas.getByRole('textbox', { name: /Vorname|First name/i }), READER.firstname);
        await userEvent.type(canvas.getByRole('textbox', { name: /Nachname|Last name/i }), READER.lastname);
        await userEvent.type(canvas.getByRole('textbox', { name: /Benutzername|Username/i }), READER.username);
        const email = canvas.getByRole('textbox', { name: /E-?mail/i });
        await userEvent.type(email, 'invalid');
        await userEvent.click(save);
        await expect(await canvas.findByText(/nicht gültig|not valid/i)).toBeVisible();
        await expect(submissions).toHaveLength(0);

        await userEvent.clear(email);
        await userEvent.type(email, READER.email);
        await userEvent.click(save);
        await expect(
            await canvas.findByRole('heading', { name: 'Statistics readers' }, { timeout: 10000 }),
        ).toBeVisible();
        await expect(submissions).toEqual([
            { firstname: READER.firstname, lastname: READER.lastname, username: READER.username, email: READER.email },
        ]);
    },
};
