import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReactNode, useEffect, useState } from 'react';
import { http, HttpResponse } from 'msw';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves in Storybook/Vite
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { UserRole } from '../../../../../enums/UserRole';
import { setStoryAuth, withAdminProviders } from '../../../../../utils/storybook/adminStoryDecorators';
import { useAppConfigContext } from '../../../../../context/useAppConfig';
import type { AgencyLegalProposal } from '../../../../../api/agency/legalProposals';
import { AgencyLegalTextWithTemplates } from './AgencyLegalTextWithTemplates';

/**
 * #1070 — a Beratungsstelle receives the privacy policy its Träger forwarded: the same
 * shared editor comparison as one rung up, plus how many Fachbereiche follow the agency text.
 * Real container and hooks, mocked HTTP (API note 1070-api.md, section 3.3).
 */

const AGENCY_ID = 101;
const TENANT_ID = 7;
const USER_ID = 'storybook-agency-admin';
const BASE = `*/service/agencyadmin/agencies/${AGENCY_ID}`;

const agencyData = {
    id: AGENCY_ID,
    tenantId: TENANT_ID,
    name: 'Beratungsstelle Nordlicht Mitte',
    topics: [
        { id: 3, name: 'Schuldnerberatung' },
        { id: 4, name: 'Schwangerschaftsberatung' },
    ],
    departments: [
        { topicId: 3, hasPublishedDpp: false },
        { topicId: 4, hasPublishedDpp: true },
    ],
    content: {},
} as any;

const tenant = {
    id: TENANT_ID,
    name: 'Träger Nordlicht',
    settings: { activeLanguages: ['de'] },
    content: {
        privacy: {
            de: '<h2>Datenschutzerklärung des Trägers</h2><p>Gilt, bis die Beratungsstelle eine eigene veröffentlicht.</p>',
        },
    },
};

const offer: AgencyLegalProposal = {
    id: 5001,
    recipientAgencyId: AGENCY_ID,
    kind: 'DPP',
    content: {
        de:
            '<h2>Datenschutzerklärung (Fassung des Trägers)</h2>' +
            '<h3>1. Verantwortliche Stelle</h3><p>Beratungsstelle [Name], [Anschrift].</p>' +
            '<h3>2. Datenschutzbeauftragte</h3><p>[Name], erreichbar unter [E-Mail].</p>' +
            '<h3>3. Zwecke der Verarbeitung</h3><p>Wir verarbeiten Ihre Angaben ausschließlich zur Beratung.</p>',
    },
    consentText: { de: 'Ich habe die {{legal_links}} gelesen.' },
    status: 'PENDING',
    revision: '5001:0',
    source: 'DRAFT',
    sourceRevision: '12:3',
    distributionId: '7c3e',
    audience: 'SELECTED',
    createdBy: 'traeger-admin',
    createdAt: '2026-09-25T14:31:07',
    departmentImpact: { affected: 1, notAffected: 1, notAffectedTopicIds: [4] },
};

const adopted: unknown[] = [];

const handlers = [
    http.get('*/service/users/data', () => HttpResponse.json({ id: USER_ID })),
    http.get('*/service/tenant/:id', () => HttpResponse.json(tenant)),
    http.get('*/service/tenantadmin/:id', () => HttpResponse.json(tenant)),
    http.get(`${BASE}/legal-versions`, () => HttpResponse.json([])),
    http.get(`${BASE}/topics/:topicId/legal-versions`, () => HttpResponse.json([])),
    http.get(`${BASE}/topics/:topicId/dpp`, () => HttpResponse.json({ content: null, publicationStatus: 'DRAFT' })),
    http.get(`${BASE}/legal-drafts/DPP`, () => new HttpResponse(null, { status: 404 })),
    http.get(`${BASE}/legal-proposals`, () => HttpResponse.json([offer])),
    http.post(`${BASE}/legal-proposals/:proposalId/adopt`, async ({ request }) => {
        adopted.push(await request.json());
        return HttpResponse.json({
            draft: {
                kind: 'DPP',
                content: offer.content,
                consentText: offer.consentText,
                revision: '8c65:1',
                savedAt: '2026-09-25T15:00:00',
                originProposalId: offer.id,
            },
            proposal: { ...offer, status: 'ADOPTED' },
            departmentImpact: offer.departmentImpact,
        });
    }),
    http.post(`${BASE}/legal-proposals/:proposalId/dismiss`, () =>
        HttpResponse.json({ ...offer, status: 'DISMISSED' }),
    ),
    http.get(`${BASE}/legal-draft-archives`, () => HttpResponse.json([])),
];

/** Set the real delegation policy before mounting the template actions. */
const LegalDelegation = ({ allowed = false, children }: { allowed?: boolean; children: ReactNode }): ReactNode => {
    const { setManualSettings } = useAppConfigContext();
    const [ready, setReady] = useState(false);
    useEffect(() => {
        setManualSettings({
            multitenancyWithSingleDomainEnabled: true,
            legalContentChangesBySingleTenantAdminsAllowed: allowed,
        });
        setReady(true);
    }, [allowed, setManualSettings]);
    return ready ? children : null;
};

const meta = {
    title: 'Settings/Beratungsstellen/Rechtliches/AgencyLegalText/Received template (Beratungsstelle)',
    id: 'organisms-legal-agencylegaltext-received-template-beratungsstelle',
    component: AgencyLegalTextWithTemplates,
    parameters: { layout: 'fullscreen', msw: { handlers } },
    decorators: [
        (Story) => {
            adopted.length = 0;
            return withAdminProviders(() => (
                <div style={{ minHeight: 900, padding: 16 }}>
                    <Story />
                </div>
            ));
        },
    ],
    args: { agencyData, field: 'privacy' },
} satisfies Meta<typeof AgencyLegalTextWithTemplates>;

export default meta;
type Story = StoryObj<typeof meta>;

const LOAD = { timeout: 10000 };

/** The Träger forwarded its privacy policy: preview opens the reference beside one editor, with Fachbereich impact. */
export const AgencyWithNewTemplate: Story = {
    beforeEach: () => setStoryAuth([UserRole.AgencyAdmin], TENANT_ID),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(
            await within(canvasElement.ownerDocument.body).findByRole('button', { name: 'Vorschau anzeigen' }, LOAD),
        );
        const region = await canvas.findByRole(
            'complementary',
            { name: /Vorlage Ihres Trägers · Datenschutzerklärung/ },
            LOAD,
        );
        await expect(within(region).getByText(/folgt ihm 1 Fachbereich/)).toBeVisible();
        const adopt = within(region).getByRole('button', { name: 'Vorlage übernehmen' });
        await waitFor(() => expect(adopt).toBeEnabled(), LOAD);
    },
};

/** Adopting into the empty agency draft: the agency-wide text now holds the Träger wording. */
export const AgencyAdoptsTemplate: Story = {
    beforeEach: () => setStoryAuth([UserRole.AgencyAdmin], TENANT_ID),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const page = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await within(canvasElement.ownerDocument.body).findByRole('button', { name: 'Vorschau anzeigen' }, LOAD),
        );
        const adopt = await canvas.findByRole('button', { name: 'Vorlage übernehmen' }, LOAD);
        await waitFor(() => expect(adopt).toBeEnabled(), LOAD);
        await userEvent.click(adopt);
        // Schwangerschaftsberatung has its own published text, so the scope is asked first (#1724, S1).
        const dialog = await page.findByRole('dialog');
        await userEvent.click(within(dialog).getByRole('radio', { name: /Nur für Fachbereiche ohne eigenen Text/ }));
        await userEvent.click(within(dialog).getByRole('button', { name: 'Vorlage übernehmen' }));
        await waitFor(() =>
            expect(adopted).toEqual([
                expect.objectContaining({ mode: 'CREATE_IF_EMPTY', expectedProposalRevision: '5001:0' }),
            ]),
        );
        await expect(await page.findByText(/Veröffentlicht ist noch nichts/, {}, LOAD)).toBeInTheDocument();
    },
};

/**
 * Adopting "for all Fachbereiche" (#1724, B2/S1): the scope dialog names how many own texts the
 * template replaces, and the adoption records the Fachbereich whose own text goes on publish.
 */
export const AgencyAdoptsTemplateForAllDepartments: Story = {
    beforeEach: () => setStoryAuth([UserRole.AgencyAdmin], TENANT_ID),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const page = within(canvasElement.ownerDocument.body);
        await userEvent.click(await page.findByRole('button', { name: 'Vorschau anzeigen' }, LOAD));
        const adopt = await canvas.findByRole('button', { name: 'Vorlage übernehmen' }, LOAD);
        await waitFor(() => expect(adopt).toBeEnabled(), LOAD);
        await userEvent.click(adopt);
        const dialog = await page.findByRole('dialog');
        // The legend names the choice for screen readers; it is visually hidden.
        await expect(
            within(dialog).getByText('Für welche Fachbereiche gilt die Vorlage?', { selector: 'legend' }),
        ).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole('radio', { name: /ersetzt 1 eigenen Text/ }));
        await userEvent.click(within(dialog).getByRole('button', { name: 'Vorlage übernehmen' }));
        await waitFor(() => expect(adopted).toEqual([expect.objectContaining({ replaceTopicIds: [4] })]));
    },
};

/** Platform lock: the template is still readable, the lock reason is named, adopting is off. */
export const AgencyReadOnlyUnderPlatformLock: Story = {
    beforeEach: () => setStoryAuth([UserRole.AgencyAdmin], TENANT_ID),
    decorators: [
        (Story) => (
            <LegalDelegation>
                <Story />
            </LegalDelegation>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(
            await within(canvasElement.ownerDocument.body).findByRole('button', { name: 'Vorschau anzeigen' }, LOAD),
        );
        const region = await canvas.findByRole(
            'complementary',
            { name: /Vorlage Ihres Trägers · Datenschutzerklärung/ },
            LOAD,
        );
        await expect(within(region).getByRole('note')).toHaveTextContent(/plattformweit gesperrt/);
        await expect(within(region).getByRole('button', { name: 'Vorlage übernehmen' })).toBeDisabled();
        await expect(within(region).getByRole('button', { name: 'Verwerfen' })).toBeDisabled();
    },
};

/** #1070: the normal Beratungsstelle-admin bundle adopts a received template into an unpublished draft. */
export const RestrictedAgencyAdminAdoptsTemplate: Story = {
    ...AgencyAdoptsTemplate,
    beforeEach: () => setStoryAuth([UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin], TENANT_ID),
    decorators: [
        (Story) => (
            <LegalDelegation allowed>
                <Story />
            </LegalDelegation>
        ),
    ],
};

/** #1070: the same role can read the offer under the platform lock, but cannot adopt or dismiss it. */
export const RestrictedAgencyAdminReadOnlyUnderPlatformLock: Story = {
    ...AgencyReadOnlyUnderPlatformLock,
    beforeEach: () => setStoryAuth([UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin], TENANT_ID),
    play: async (context) => {
        await AgencyReadOnlyUnderPlatformLock.play?.(context);
        const canvas = within(context.canvasElement);
        await expect(canvas.queryByRole('button', { name: 'Veröffentlichen' })).not.toBeInTheDocument();
        await expect(canvas.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument();
        await expect(adopted).toHaveLength(0);
    },
};

/** Phone 390: preview opens a readable reference while the draft stays in its one editor. */
export const AgencyMobile390: Story = {
    globals: { viewport: { value: 'phone', isRotated: false } },
    beforeEach: () => setStoryAuth([UserRole.AgencyAdmin], TENANT_ID),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const storyCanvas = canvasElement;
        const originalWidth = storyCanvas.style.width;
        // Phone width includes the story's 16px gutters on either side.
        storyCanvas.style.width = '358px';
        await userEvent.click(
            await within(canvasElement.ownerDocument.body).findByRole('button', { name: 'Vorschau anzeigen' }, LOAD),
        );
        const reference = await canvas.findByRole(
            'complementary',
            { name: /Vorlage Ihres Trägers · Datenschutzerklärung/ },
            LOAD,
        );
        // The document tile unfolds with an animation; wait until it is open.
        await waitFor(() =>
            expect(within(reference).getByRole('button', { name: 'Vorlage übernehmen' })).toBeVisible(),
        );
        await Promise.all(
            within(reference)
                .getAllByRole('button')
                .map((action) =>
                    expect(action.getBoundingClientRect().right).toBeLessThanOrEqual(
                        reference.getBoundingClientRect().right,
                    ),
                ),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Bearbeiten' }));
        await expect(canvas.getAllByRole('textbox')).toHaveLength(1);
        await userEvent.click(within(reference).getByRole('button', { name: 'Vergleichsansicht schließen' }));
        await expect(canvas.queryByRole('complementary')).not.toBeInTheDocument();
        storyCanvas.style.width = originalWidth;
    },
};

/** A newly received template remains discoverable while the shared legal tile is closed. */
export const ClosedTileNewTemplate: Story = {
    args: { collapsible: true },
    beforeEach: () => setStoryAuth([UserRole.AgencyAdmin], TENANT_ID),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const page = within(canvasElement.ownerDocument.body);
        const tileButton = await canvas.findByRole(
            'button',
            { name: /Datenschutzerklärung der Beratungsstelle/, expanded: false },
            LOAD,
        );
        await expect(canvas.queryByTestId('m3-editor')).not.toBeInTheDocument();
        await userEvent.click(await page.findByRole('button', { name: 'Vorschau anzeigen' }, LOAD));
        await expect(tileButton).toHaveAttribute('aria-expanded', 'true');
        const reference = await canvas.findByRole(
            'complementary',
            { name: /Vorlage Ihres Trägers · Datenschutzerklärung/ },
            LOAD,
        );
        await waitFor(() => expect(reference).toBeVisible(), LOAD);
        const editor = await canvas.findByTestId('m3-editor', {}, LOAD);
        const owner = editor.parentElement!;
        await waitFor(() => expect(owner.contains(canvasElement.ownerDocument.activeElement)).toBe(true), LOAD);
        await userEvent.click(tileButton);
        await expect(tileButton).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(tileButton);
        await waitFor(() => expect(reference).toBeVisible(), LOAD);
        await expect(page.queryByRole('button', { name: 'Vorschau anzeigen' })).not.toBeInTheDocument();
    },
};
