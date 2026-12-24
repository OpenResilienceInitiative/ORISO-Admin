import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook 10 subpath export.
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import { Form } from 'antd';
import { useLayoutEffect } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { buildOrisoMuiTheme } from '../../../../../theme/orisoMuiTheme';
import { UseAppConfigProvider, useAppConfigContext } from '../../../../../context/useAppConfig';
import { UserRole } from '../../../../../enums/UserRole';
import { setStoryAuth } from '../../../../../utils/storybook/adminStoryDecorators';
import { AgencySettings } from '.';

/**
 * ORISO-UserService#1264 (ADR-014 amendment 2026-09-25): the global switch
 * `oneTopicPerAgencyEnabled` turns the topic picker into a single-select. An agency that already
 * holds several topics keeps showing all of them, can shed topics but not gain one.
 */
const topics = [
    { id: 1, name: 'Allgemeine Sozialberatung', status: 'ACTIVE' },
    { id: 2, name: 'Schuldnerberatung', status: 'ACTIVE' },
    { id: 3, name: 'Suchtberatung', status: 'ACTIVE' },
];

const SeedPerTraeger = () => {
    const { setManualSettings } = useAppConfigContext();
    useLayoutEffect(
        () => setManualSettings({ multitenancyEnabled: true, multitenancyWithSingleDomainEnabled: false }),
        [setManualSettings],
    );
    return null;
};

const SeedSwitch = ({ on }: { on: boolean }) => {
    const { setManualSettings } = useAppConfigContext();
    useLayoutEffect(() => setManualSettings({ oneTopicPerAgencyEnabled: on }), [on, setManualSettings]);
    return null;
};

const meta: Meta<typeof AgencySettings> = {
    title: 'Settings/Beratungsstellen/Stammdaten & Mehr/TopicPicker',
    id: 'organisms-agency-agencysettings-topicpicker',
    component: AgencySettings,
    args: { isEditMode: true },
    parameters: {
        msw: { handlers: [http.get('*/service/topic*', () => HttpResponse.json(topics))] },
    },
    decorators: [
        // MUI follows the scheme as in the Admin (OrisoMuiThemeProvider), so the dark story shows the real list.
        (Story, { parameters, globals }) => (
            <UseAppConfigProvider>
                <SeedSwitch on={Boolean(parameters.oneTopicPerAgency)} />
                {parameters.perTraeger ? <SeedPerTraeger /> : null}
                <ThemeProvider theme={buildOrisoMuiTheme({ scheme: globals.scheme === 'dark' ? 'dark' : 'light' })}>
                    <div style={{ maxWidth: 440 }}>
                        <Form layout="vertical" initialValues={{ topicIds: parameters.topicIds ?? [] }}>
                            <Story />
                        </Form>
                    </div>
                </ThemeProvider>
            </UseAppConfigProvider>
        ),
    ],
};
export default meta;
type Story = StoryObj<typeof AgencySettings>;

// Exact label: the counsellor-permission select in edit mode also says "Themen & Fachbereiche …".
// T-W8: the picker lists topics, so it is labelled "Themen" / "Topics", not "Fachbereich(e)".
const TOPIC_PICKER = /^(Themen|Topics)$/;

const pick = async (canvasElement: HTMLElement, name: string) => {
    const combobox = await within(canvasElement).findByRole('combobox', { name: TOPIC_PICKER });
    // The multi-select keeps its list open after a pick; clicking again would close it.
    if (!within(document.body).queryByRole('listbox')) await userEvent.click(combobox);
    await userEvent.click(await within(document.body).findByRole('option', { name }));
};

export const SwitchOffMultiSelect: Story = {
    parameters: { oneTopicPerAgency: false },
    play: async ({ canvasElement }) => {
        await pick(canvasElement, 'Allgemeine Sozialberatung');
        await pick(canvasElement, 'Schuldnerberatung');
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('button', { name: 'Allgemeine Sozialberatung' })).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'Schuldnerberatung' })).toBeVisible();
    },
};

export const SwitchOnSingleSelect: Story = {
    parameters: { oneTopicPerAgency: true, topicIds: [{ value: '1', label: 'Allgemeine Sozialberatung' }] },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const combobox = await canvas.findByRole('combobox', { name: TOPIC_PICKER });
        await waitFor(() => expect(combobox).toHaveValue('Allgemeine Sozialberatung'));
        await expect(canvas.getByText(/nur ein Thema \(Fachbereich\) pro Beratungsstelle/)).toBeVisible();
        await pick(canvasElement, 'Schuldnerberatung');
        await expect(combobox).toHaveValue('Schuldnerberatung');
        await expect(canvas.queryByRole('button', { name: 'Allgemeine Sozialberatung' })).toBeNull();
    },
};

export const SwitchOnLegacyMultiTopicAgency: Story = {
    parameters: {
        oneTopicPerAgency: true,
        topicIds: [
            { value: '1', label: 'Allgemeine Sozialberatung' },
            { value: '2', label: 'Schuldnerberatung' },
        ],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            await canvas.findByText(/2 Themen\. .*nur ein Thema \(Fachbereich\) pro Beratungsstelle/),
        ).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'Allgemeine Sozialberatung' })).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'Schuldnerberatung' })).toBeVisible();
        await userEvent.click(canvas.getByRole('combobox', { name: TOPIC_PICKER }));
        const extra = await within(document.body).findByRole('option', { name: 'Suchtberatung' });
        await expect(extra).toHaveAttribute('aria-disabled', 'true');
    },
};

/** Relative luminance (WCAG) of an `rgb(...)` colour. */
const luminance = (rgb: string) => {
    const [r, g, b] = (rgb.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((channel) => {
        const c = Number(channel) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

/** T-W8 (Dev flow test, 30 Nov): in the dark Admin the topic list opened white. */
export const DarkSchemeList: Story = {
    globals: { scheme: 'dark' },
    parameters: { oneTopicPerAgency: false },
    play: async ({ canvasElement }) => {
        await userEvent.click(await within(canvasElement).findByRole('combobox', { name: TOPIC_PICKER }));
        const listbox = await within(document.body).findByRole('listbox');
        const paper = listbox.closest<HTMLElement>('.MuiPaper-root') ?? listbox;
        const { backgroundColor, color } = getComputedStyle(paper);
        // A dark surface, and its text readable on it.
        await expect(luminance(backgroundColor)).toBeLessThan(0.2);
        await expect(contrast(backgroundColor, color)).toBeGreaterThanOrEqual(4.5);
    },
};

/**
 * ORISO-Admin#1496: with one domain per Träger, a platform admin is offered only the topics of the
 * Träger chosen for the new centre.
 */
export const PlatformAdminPerTraeger: Story = {
    args: { isEditMode: false },
    parameters: { perTraeger: true },
    beforeEach({ msw }) {
        setStoryAuth([UserRole.TenantAdmin, UserRole.AgencyAdmin], 0);
        msw.use(
            http.get('*/service/tenantadmin/search', () =>
                HttpResponse.json({
                    total: 1,
                    _embedded: [{ _embedded: { id: 7, name: 'Caritas Nord' } }],
                }),
            ),
            http.get('*/service/topicadmin/catalogue', () =>
                HttpResponse.json({
                    groups: [],
                    topics: [
                        { id: 1, tenantId: 1, status: 'ACTIVE', name: { de: 'Schuldnerberatung' } },
                        { id: 2, tenantId: 7, status: 'ACTIVE', name: { de: 'Suchtberatung' } },
                    ],
                }),
            ),
        );
    },
    play: async ({ canvas, userEvent: user }) => {
        await user.click(await canvas.findByRole('combobox', { name: /Trägerzuordnung|Provider assignment/ }));
        await user.click(await within(document.body).findByRole('option', { name: 'Caritas Nord' }));
        await user.click(await canvas.findByRole('combobox', { name: TOPIC_PICKER }));
        await expect(await within(document.body).findByRole('option', { name: 'Suchtberatung' })).toBeVisible();
        await expect(within(document.body).queryByRole('option', { name: 'Schuldnerberatung' })).toBeNull();
    },
};
