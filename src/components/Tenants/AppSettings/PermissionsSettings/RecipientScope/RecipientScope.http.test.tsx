import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { snackbar as notification } from '../../../../Snackbar';
import i18n from '../../../../../i18n';
import { SuperAdminPermissionsSettings } from '../SuperAdminPermissionsSettings';
import { TenantPermissionsSettings } from '../TenantPermissionsSettings';

// Seam 3: the HTTP boundary (global fetch) of the "Internal group chats" tile. The real hooks, API
// modules and view run; only TenantService is stubbed, as ORISO-TenantService#321 serves it.

vi.mock('../CaseHandoverCard', () => ({ CaseHandoverCard: () => null }));

type Scope = { value: string; mode: string; inherited?: boolean };
type Body = Record<string, unknown> & { internalGroupChat?: { recipientScope: Scope } };

const wait = (ms: number) =>
    new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
    });

const server = {
    /** Resolved answer of GET permission-policies / controls; `undefined` = backend without the field. */
    scope: undefined as Scope | undefined,
    failNextPut: false,
    puts: [] as Body[],
};

const answer = (base: Record<string, unknown>) =>
    Response.json(server.scope ? { ...base, internalGroupChat: { recipientScope: server.scope } } : base);

const store = (body: Body) => {
    if (body.internalGroupChat) {
        server.scope = { ...body.internalGroupChat.recipientScope, inherited: false };
    }
};

const fetchStub = vi.fn(async (request: Request) => {
    const { pathname } = new URL(request.url);
    const isPut = request.method === 'PUT';
    // A real network takes time; an instant answer hides what the page shows while a save is in flight.
    if (isPut) await wait(60);
    if (isPut && server.failNextPut) {
        server.failNextPut = false;
        return new Response('{}', { status: 400 });
    }
    if (pathname.endsWith('/tenantadmin/7/permission-policies')) {
        if (isPut) {
            const body = (await request.json()) as Body;
            server.puts.push(body);
            store(body);
        }
        return answer({
            tenantId: 7,
            policies: { featureCallsEnabled: { value: true, mode: 'SUGGESTED', inherited: true } },
        });
    }
    if (pathname.endsWith('/tenantadmin/controls')) {
        if (isPut) {
            const body = (await request.json()) as Body;
            server.puts.push(body);
            store(body);
        }
        return answer({ permissionsPageEnabled: true, permissionPolicies: {} });
    }
    if (pathname.endsWith('/tenantadmin/7')) {
        return Response.json({ id: 7, name: 'Träger Süd', settings: {} });
    }
    return Response.json({});
});

/** A fresh QueryClient per mount = a page reload. */
const mountTenant = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <TenantPermissionsSettings tenantId="7" />
        </QueryClientProvider>,
    );
const mountPlatform = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <SuperAdminPermissionsSettings tenantId="platform" />
        </QueryClientProvider>,
    );

const tile = async () => {
    const control = await screen.findByTestId('recipient-scope-control');
    return within(control);
};

beforeAll(async () => {
    await i18n.changeLanguage('en');
});

type Control = Awaited<ReturnType<typeof tile>>;
/**
 * Picks "<scope> · <Adjustable|Requirement>" the way an admin does it: the scope pill, then the lock
 * if the mode differs. Each step is saved at once, so it waits for the save before the next one.
 */
const pick = async (user: ReturnType<typeof userEvent.setup>, control: Control, entry: string) => {
    const [scope, mode] = entry.split(' · ');
    const pillButton = control.getByRole('checkbox', { name: scope });
    if (pillButton.getAttribute('aria-checked') !== 'true') {
        await user.click(pillButton);
        await waitFor(() => expect(control.getByRole('checkbox', { name: scope })).toBeEnabled());
    }
    const lock = control.queryByRole('button', { name: /: (Adjustable|Requirement) – / });
    if (lock && !lock.getAttribute('aria-label')?.includes(`: ${mode} – `)) {
        await user.click(lock);
    }
};
/** Asserts the chosen "<scope> · <mode>" and returns the scope pill. */
const shows = (control: Control, entry: string) => {
    const [scope, mode] = entry.split(' · ');
    expect(control.getAllByText(mode, { exact: true }).length).toBeGreaterThan(0);
    const pillButton = control.getByRole('checkbox', { name: scope });
    expect(pillButton).toHaveAttribute('aria-checked', 'true');
    return pillButton;
};

beforeEach(() => {
    vi.spyOn(notification, 'success').mockImplementation(() => undefined);
    vi.spyOn(notification, 'error').mockImplementation(() => undefined);
    server.scope = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };
    server.failNextPut = false;
    server.puts.length = 0;
    fetchStub.mockClear();
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
        fetchStub(input instanceof Request ? input : new Request(input, init)),
    );
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('Träger admin', () => {
    it('is read-only with a note while the backend does not send the field, and sends no save', async () => {
        server.scope = undefined;
        mountTenant();
        const control = await tile();
        await waitFor(() => expect(control.getByText('This setting is not available yet.')).toBeInTheDocument());
        expect(shows(control, 'Counselling centre only · Adjustable')).toBeDisabled();
        expect(server.puts).toHaveLength(0);
    });

    it('saves a Träger choice as a recommendation, never with the read-only marker, and says it is saved', async () => {
        const user = userEvent.setup();
        server.scope = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };
        mountTenant();
        const control = await tile();
        await pick(user, control, 'Provider-wide · Adjustable');

        await waitFor(() =>
            expect(server.puts.at(-1)).toMatchObject({
                tenantId: 7,
                policies: {},
                internalGroupChat: { recipientScope: { value: 'TENANT', mode: 'SUGGESTED' } },
            }),
        );
        expect(server.puts.at(-1)?.policies).toEqual({});
        expect(server.puts.at(-1)?.internalGroupChat?.recipientScope).not.toHaveProperty('inherited');
        await waitFor(() =>
            expect(notification.success).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'Recipient scope saved.' }),
            ),
        );
    });

    it('reads the saved value back after a reload', async () => {
        const user = userEvent.setup();
        server.scope = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };
        const view = mountTenant();
        let control = await tile();
        await pick(user, control, 'Platform-wide · Adjustable');
        await waitFor(() => expect(server.puts).toHaveLength(1));

        view.unmount();
        mountTenant();
        control = await tile();
        await waitFor(() => expect(shows(control, 'Platform-wide · Adjustable')).toBeEnabled());
        expect(control.getByText('Set by this provider')).toBeInTheDocument();
    });

    it('sees the choice locked when the platform enforces it, and no save goes out', async () => {
        server.scope = { value: 'TENANT', mode: 'ENFORCED', inherited: true };
        mountTenant();
        const control = await tile();
        await waitFor(() => expect(shows(control, 'Provider-wide · Requirement')).toBeDisabled());
        expect(server.puts).toHaveLength(0);
    });

    it('shows an error and the saved value again when the server rejects the save', async () => {
        const user = userEvent.setup();
        mountTenant();
        const control = await tile();
        server.failNextPut = true;
        await pick(user, control, 'Platform-wide · Adjustable');

        // The failure is a pop-up on the shared snackbar channel (outside the tile).
        expect(await screen.findByRole('alert')).toHaveTextContent(/could not be saved/);
        // Rolling back the cache must not clear the error a moment later.
        await wait(150);
        expect(screen.getByRole('alert')).toHaveTextContent(/could not be saved/);
        expect(shows(control, 'Counselling centre only · Adjustable')).toBeEnabled();
        expect(notification.success).not.toHaveBeenCalled();
    });

    it('does not write the scope back when another switch on the same tile changes', async () => {
        const user = userEvent.setup();
        server.scope = { value: 'TENANT', mode: 'SUGGESTED', inherited: true };
        mountTenant();
        await tile();
        const card = screen.getByTestId('chat-type-card-groupInternal');
        const emailSwitch = await waitFor(() => {
            const found = card.querySelector<HTMLElement>('[data-feature-policy="featureInternalGroupChatEnabled"]');
            expect(found).not.toBeNull();
            return found as HTMLElement;
        });
        await user.click(within(emailSwitch).getByRole('button', { name: /: (Active|Inactive) – / }));

        await waitFor(() => expect(server.puts).toHaveLength(1));
        // An echo would turn the inherited value into a Träger override that stops following the platform.
        expect(server.puts[0]).not.toHaveProperty('internalGroupChat');
    });
});

describe('platform admin', () => {
    it('makes the scope a requirement and reads it back after a reload', async () => {
        const user = userEvent.setup();
        server.scope = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };
        const view = mountPlatform();
        let control = await tile();
        await pick(user, control, 'Platform-wide · Requirement');

        await waitFor(() =>
            expect(server.puts.at(-1)?.internalGroupChat).toEqual({
                recipientScope: { value: 'PLATFORM', mode: 'ENFORCED' },
            }),
        );

        await waitFor(() =>
            expect(notification.success).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'Recipient scope saved.' }),
            ),
        );

        view.unmount();
        mountPlatform();
        control = await tile();
        await waitFor(() => expect(shows(control, 'Platform-wide · Requirement')).toBeEnabled());
    });

    it('shows an error and the saved value again when the server rejects the save', async () => {
        const user = userEvent.setup();
        server.scope = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };
        mountPlatform();
        const control = await tile();
        server.failNextPut = true;
        await pick(user, control, 'Platform-wide · Adjustable');

        // The failure is a pop-up on the shared snackbar channel (outside the tile).
        expect(await screen.findByRole('alert')).toHaveTextContent(/could not be saved/);
        await wait(150);
        expect(screen.getByRole('alert')).toHaveTextContent(/could not be saved/);
        expect(shows(control, 'Counselling centre only · Adjustable')).toBeEnabled();
    });

    it('keeps a stored scope when another platform switch is saved, but never sends the read-only marker', async () => {
        const user = userEvent.setup();
        server.scope = { value: 'TENANT', mode: 'ENFORCED', inherited: false };
        mountPlatform();
        await tile();
        const card = screen.getByTestId('chat-type-card-groupInternal');
        const emailSwitch = await waitFor(() => {
            const found = card.querySelector<HTMLElement>('[data-feature-policy="featureInternalGroupChatEnabled"]');
            expect(found).not.toBeNull();
            return found as HTMLElement;
        });
        await user.click(within(emailSwitch).getByRole('button', { name: /: (Active|Inactive) – / }));

        await waitFor(() => expect(server.puts).toHaveLength(1));
        expect(server.puts[0].internalGroupChat).toEqual({ recipientScope: { value: 'TENANT', mode: 'ENFORCED' } });
    });

    it('does not turn the untouched default into a stored value when another switch is saved', async () => {
        const user = userEvent.setup();
        server.scope = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };
        mountPlatform();
        await tile();
        const card = screen.getByTestId('chat-type-card-groupInternal');
        const emailSwitch = await waitFor(() => {
            const found = card.querySelector<HTMLElement>('[data-feature-policy="featureInternalGroupChatEnabled"]');
            expect(found).not.toBeNull();
            return found as HTMLElement;
        });
        await user.click(within(emailSwitch).getByRole('button', { name: /: (Active|Inactive) – / }));

        await waitFor(() => expect(server.puts).toHaveLength(1));
        expect(server.puts[0]).not.toHaveProperty('internalGroupChat');
    });
});
