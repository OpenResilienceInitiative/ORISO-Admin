import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { clearSessionTokens, setSessionTokens } from '../../../api/auth/tokenSessionStore';
import { UseAppConfigProvider } from '../../../context/useAppConfig';
import { CallKeyRotationSettingsCard, CallKeyRotationSettingsCardContainer } from '.';

beforeAll(async () => {
    await i18n.changeLanguage('de');
});

describe('CallKeyRotationSettingsCard', () => {
    it('saves today’s behaviour and the suggested group size as defaults', async () => {
        const user = userEvent.setup();
        const onSave = vi.fn();
        render(<CallKeyRotationSettingsCard isLoading={false} onSave={onSave} />);

        await user.click(screen.getByRole('button', { name: 'Bearbeiten' }));
        await user.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith(
                { callKeyRotation: 'LEAVE', callKeyRotationJoinLimit: 10 },
                expect.anything(),
            ),
        );
    });

    it('lets the group size be switched off with 0', async () => {
        const user = userEvent.setup();
        const onSave = vi.fn();
        render(<CallKeyRotationSettingsCard rotation="JOIN_AND_LEAVE" isLoading={false} onSave={onSave} />);

        await user.click(screen.getByRole('button', { name: 'Bearbeiten' }));
        const limit = screen.getByRole('spinbutton');
        await user.clear(limit);
        await user.type(limit, '0');
        await user.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith(
                { callKeyRotation: 'JOIN_AND_LEAVE', callKeyRotationJoinLimit: 0 },
                expect.anything(),
            ),
        );
    });

    it('cannot be edited by anyone but the platform admin', () => {
        render(<CallKeyRotationSettingsCard disabled isLoading={false} onSave={vi.fn()} />);

        expect(screen.queryByRole('button', { name: 'Bearbeiten' })).not.toBeInTheDocument();
    });
});

describe('CallKeyRotationSettingsCardContainer', () => {
    const server = setupServer(http.get('*/service/settings', () => HttpResponse.json({})));
    beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
    afterAll(() => server.close());
    afterEach(() => {
        server.resetHandlers();
        clearSessionTokens();
    });

    const renderAs = (tenantId: number) => {
        const claims = { realm_access: { roles: ['agency-admin', 'tenant-admin'] }, tenantId };
        setSessionTokens(`header.${btoa(JSON.stringify(claims))}.signature`, null);
        render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <UseAppConfigProvider>
                    <CallKeyRotationSettingsCardContainer />
                </UseAppConfigProvider>
            </QueryClientProvider>,
        );
    };

    const saveNeverWithAnswer = async (status: number) => {
        const bodies: unknown[] = [];
        server.use(
            http.patch('*/service/settingsadmin', async ({ request }) => {
                bodies.push(await request.json());
                return new HttpResponse(null, { status });
            }),
        );
        const user = userEvent.setup();
        renderAs(0);
        await user.click(screen.getByRole('button', { name: 'Bearbeiten' }));
        await user.click(screen.getByRole('radio', { name: 'Schlüssel nie wechseln' }));
        await user.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(bodies).toHaveLength(1));
        return bodies[0];
    };

    it('sends the choice and the group size under the backend field names', async () => {
        expect(await saveNeverWithAnswer(200)).toMatchObject({
            callKeyRotation: 'NEVER',
            callKeyRotationJoinLimit: 10,
        });
    });

    it('says when saving failed and keeps the draft', async () => {
        await saveNeverWithAnswer(500);

        expect(
            await screen.findByText(i18n.t('globalSettings.callKeyRotation.error.generic') as string),
        ).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: 'Schlüssel nie wechseln' })).toBeChecked();
    });

    it('is read-only for a tenant admin', () => {
        renderAs(7);

        expect(screen.queryByRole('button', { name: 'Bearbeiten' })).not.toBeInTheDocument();
    });
});
