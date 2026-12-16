import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import i18n from '../../../../../i18n';
import { PermissionAction } from '../../../../../enums/PermissionAction';
import { Resource } from '../../../../../enums/Resource';
import { CaseHandoverCard } from './index';
import { SuperAdminPermissionsSettings } from '../SuperAdminPermissionsSettings';
import { TenantPermissionsSettings } from '../TenantPermissionsSettings';
import type { PolicyValue } from '../../../../../types/permissionPolicy';

// FE#1725: the card reads and writes the rules of one Träger, named by `tenantId`.
// Seam: the HTTP boundary (global fetch); the real hook and fetchData run.

const access = vi.hoisted(() => ({ isSuperAdmin: false, tenantUpdate: true }));

vi.mock('../../../../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({ isSuperAdmin: access.isSuperAdmin }),
}));
vi.mock('../../../../../hooks/useUserPermission', () => ({
    useUserPermissions: () => ({
        can: (action: PermissionAction, resource: Resource) =>
            access.tenantUpdate && action === PermissionAction.Update && resource === Resource.Tenant,
    }),
}));

type Policy = Record<string, unknown> & { code: string };

const storedPolicies = (): Policy[] => [
    {
        code: 'ADVICE_REQUESTED',
        label: 'Advice requested',
        clientConsent: 'OPT_IN',
        clientConsentMode: 'SUGGESTED',
        clientConsentRequired: true,
        accessAllowed: true,
        enabled: true,
        displayOrder: 10,
        maxAccessDurationMinutes: 180,
    },
    {
        code: 'PLANNED_ABSENCE',
        label: 'Planned absence',
        clientConsent: 'NONE',
        clientConsentMode: 'SUGGESTED',
        clientConsentRequired: false,
        accessAllowed: true,
        enabled: true,
        displayOrder: 20,
    },
];

const server = {
    store: new Map<string, Policy[]>(),
    putStatus: 200,
    reasonGetStatus: 200,
    masterPutStatus: 200,
    master: { value: true, mode: 'SUGGESTED', inherited: false } as PolicyValue<boolean>,
    canonicalWrites: [] as Array<Record<string, unknown>>,
    requests: [] as Array<{ method: string; url: string }>,
};

const fetchStub = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    server.requests.push({ method: request.method, url: request.url });
    if (url.pathname.endsWith('/controls') || url.pathname.endsWith('/permission-policies')) {
        const platform = url.pathname.endsWith('/controls');
        if (request.method === 'PUT') {
            const body = await request.json();
            server.canonicalWrites.push(body);
            if (server.masterPutStatus !== 200) return new Response('{}', { status: server.masterPutStatus });
            server.master = (platform ? body.permissionPolicies : body.policies).caseHandoverEnabled;
        }
        const policies = { caseHandoverEnabled: server.master };
        return Response.json(
            platform ? { permissionsPageEnabled: true, permissionPolicies: policies } : { tenantId: 7, policies },
        );
    }
    if (!url.pathname.endsWith('/case-handover/reason-policies')) {
        return request.method === 'GET'
            ? Response.json({ id: 7, name: 'Synthetic handover tenant', settings: {} })
            : new Response('not found', { status: 404 });
    }
    const tenantId = url.searchParams.get('tenantId') ?? '';
    if (request.method === 'GET') {
        if (server.reasonGetStatus !== 200)
            return new Response('private upstream failure body', { status: server.reasonGetStatus });
        return Response.json(server.store.get(tenantId) ?? []);
    }
    if (server.putStatus !== 200) {
        return new Response('{}', { status: server.putStatus });
    }
    const body = (await request.json()) as Policy[];
    // Mirror UserService: the bare consent value comes back, the mode beside it.
    const saved = body.map((policy) => {
        const consent = policy.clientConsent as { value: string; mode: string } | string | undefined;
        return typeof consent === 'object'
            ? { ...policy, clientConsent: consent.value, clientConsentMode: consent.mode }
            : policy;
    });
    server.store.set(tenantId, saved);
    return Response.json(saved);
});

/** A fresh QueryClient per mount = a page reload. */
const mountCard = (tenantId?: number) =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <CaseHandoverCard tenantId={tenantId} />
        </QueryClientProvider>,
    );

const clientConsentButton = () => screen.findByRole('button', { name: /Advice seeker.*Choose how/i });

const chooseClientConsent = async (reasonTab: RegExp, option: RegExp) => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: reasonTab }));
    await user.click(await clientConsentButton());
    await user.click(screen.getByRole('button', { name: option }));
};

beforeAll(async () => {
    await i18n.changeLanguage('en');
});

beforeEach(() => {
    access.isSuperAdmin = false;
    access.tenantUpdate = true;
    server.store.clear();
    server.store.set('7', storedPolicies());
    server.store.set('8', storedPolicies());
    server.putStatus = 200;
    server.reasonGetStatus = 200;
    server.masterPutStatus = 200;
    server.master = { value: true, mode: 'SUGGESTED', inherited: false };
    server.canonicalWrites.length = 0;
    server.requests.length = 0;
    vi.stubGlobal('fetch', fetchStub);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('CaseHandoverCard against the reason-policy endpoint', () => {
    it('saves a changed rule for the named Träger and shows it again after a reload', async () => {
        const { unmount } = mountCard(7);
        await chooseClientConsent(/Planned/i, /^Immediately, can object$/i);

        await waitFor(() => expect(server.store.get('7')?.[1]).toMatchObject({ clientConsent: 'OPT_OUT' }));
        expect(server.store.get('8')?.[1]).toMatchObject({ clientConsent: 'NONE' });
        expect(server.requests.filter((request) => request.method === 'PUT').map((r) => r.url)).toEqual([
            expect.stringMatching(/reason-policies\?tenantId=7$/),
        ]);
        unmount();

        mountCard(7);
        await screen.findByRole('tab', { name: /Planned/i });
        await userEvent.setup().click(screen.getByRole('tab', { name: /Planned/i }));
        expect(await clientConsentButton()).toHaveAccessibleName(/Immediately, can object/i);
        expect(server.requests.at(-1)?.url).toMatch(/reason-policies\?tenantId=7$/);
    });

    it('shows an error and keeps the edit visible when saving fails', async () => {
        server.putStatus = 500;
        mountCard(7);
        await chooseClientConsent(/Planned/i, /^Immediately, can object$/i);

        const alert = await screen.findByTestId('case-handover-save-error');
        expect(alert).toHaveTextContent(/not saved/i);
        expect(await clientConsentButton()).toHaveAccessibleName(/Immediately, can object/i);
        expect(server.store.get('7')?.[1]).toMatchObject({ clientConsent: 'NONE' });
    });

    it('says when the Träger may not be changed by this admin', async () => {
        server.putStatus = 403;
        mountCard(7);
        await chooseClientConsent(/Planned/i, /^Immediately, can object$/i);

        expect(await screen.findByTestId('case-handover-save-error')).toHaveTextContent(/not allowed/i);
    });

    it('discards a rejected legacy edit without retrying the write', async () => {
        server.putStatus = 403;
        mountCard(7);
        await chooseClientConsent(/Planned/i, /^Immediately, can object$/i);
        const alert = await screen.findByTestId('case-handover-save-error');
        expect(await clientConsentButton()).toHaveAccessibleName(/Immediately, can object/i);
        await userEvent.click(within(alert).getByRole('button', { name: /discard change/i }));
        expect(await clientConsentButton()).toHaveAccessibleName(/Inform only/i);
        expect(screen.queryByTestId('case-handover-save-error')).not.toBeInTheDocument();
        expect(server.requests.filter(({ method }) => method === 'PUT')).toHaveLength(1);
    });

    it('retries the failed save from the error message', async () => {
        server.putStatus = 500;
        mountCard(7);
        await chooseClientConsent(/Planned/i, /^Immediately, can object$/i);
        const alert = await screen.findByTestId('case-handover-save-error');

        server.putStatus = 200;
        await userEvent.setup().click(within(alert).getByRole('button', { name: /try again/i }));

        await waitFor(() => expect(server.store.get('7')?.[1]).toMatchObject({ clientConsent: 'OPT_OUT' }));
        await waitFor(() => expect(screen.queryByTestId('case-handover-save-error')).not.toBeInTheDocument());
    });

    it('shows a BST admin the rules read-only with a note that the Träger admin sets them', async () => {
        access.tenantUpdate = false;
        mountCard(7);
        await userEvent.setup().click(await screen.findByRole('tab', { name: /Planned/i }));

        expect(screen.getByText(/provider administration sets these rules/i)).toBeInTheDocument();
        expect(await clientConsentButton()).toBeDisabled();
        expect(server.requests.every((request) => request.method === 'GET')).toBe(true);
    });

    it('lets a platform admin edit any Träger', async () => {
        access.isSuperAdmin = true;
        access.tenantUpdate = false;
        mountCard(8);
        await chooseClientConsent(/Planned/i, /^Immediately, can object$/i);

        await waitFor(() => expect(server.store.get('8')?.[1]).toMatchObject({ clientConsent: 'OPT_OUT' }));
        expect(screen.queryByText(/provider administration sets these rules/i)).not.toBeInTheDocument();
    });

    it('does not request unscoped rules when the policy source is missing', async () => {
        access.isSuperAdmin = true;
        mountCard(undefined);

        expect(await screen.findByText(/No handover rules were loaded/i)).toBeInTheDocument();
        expect(server.requests).toHaveLength(0);
    });

    it('shows every current reason the endpoint returns, without the hidden legacy emergency', async () => {
        server.store.set('7', [
            ...storedPolicies(),
            { ...storedPolicies()[1], code: 'UNPLANNED_ABSENCE', label: 'Unplanned absence', displayOrder: 40 },
            { ...storedPolicies()[1], code: 'ASSIGNMENT_ENDED', label: 'Assignment ended', displayOrder: 50 },
            { ...storedPolicies()[1], code: 'OTHER_EMERGENCY', label: 'Other emergency', displayOrder: 60 },
            { ...storedPolicies()[1], code: 'NEW_PLATFORM_REASON', label: 'New platform reason', displayOrder: 70 },
        ]);
        mountCard(7);

        const tabs = within(await screen.findByRole('tablist', { name: /Handover reasons/i })).getAllByRole('tab');
        expect(tabs.map((tab) => tab.textContent)).toEqual(
            expect.arrayContaining([
                expect.stringMatching(/Advice/i),
                expect.stringMatching(/Planned/i),
                expect.stringMatching(/Unplanned/i),
                expect.stringMatching(/ended|left/i),
                'New platform reason',
            ]),
        );
        expect(tabs.map((tab) => tab.textContent)).not.toContainEqual(expect.stringMatching(/emergency/i));
    });

    it('explains in the menu what the client experiences with each consent option', async () => {
        mountCard(7);
        await userEvent.setup().click(await clientConsentButton());

        const option = (name: RegExp) => screen.getByRole('button', { name });
        expect(option(/^Inform only$/i)).toHaveAccessibleDescription(/not asked.*immediately/i);
        expect(option(/^Only after consent$/i)).toHaveAccessibleDescription(/asked first.*agrees/i);
        expect(option(/^Immediately, can object$/i)).toHaveAccessibleDescription(/immediately.*informed.*object/i);
        expect(screen.queryByRole('button', { name: /^Silent handover$/i })).toBeNull(); // old wire format cannot store SILENT
        // Shown as text in the menu, not only to screen readers.
        expect(screen.getAllByText(/access starts immediately, the advice seeker is informed/i)[0]).toBeVisible();
    });

    it('has the consent explanations in German as well', () => {
        const de = i18n.getFixedT('de');
        expect(de('tenants.permissions.consent.effect.OPT_OUT')).toMatch(/sofort.*widersprechen/);
        expect(de('tenants.permissions.consent.effect.OPT_IN')).toMatch(/vorher gefragt/);
        expect(de('tenants.permissions.consent.effect.NONE')).toMatch(/nicht gefragt/);
    });

    it('explains opt-out in one sentence, in German and English', () => {
        const oneSentence = /^[^.!?]+[.!?]$/;
        expect(i18n.getFixedT('de')('tenants.permissions.consent.effect.OPT_OUT')).toMatch(oneSentence);
        expect(i18n.getFixedT('en')('tenants.permissions.consent.effect.OPT_OUT')).toMatch(oneSentence);
    });
});

const mountPolicyPage = (level: 'platform' | 'tenant') =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {level === 'platform' ? (
                <SuperAdminPermissionsSettings tenantId="platform" />
            ) : (
                <TenantPermissionsSettings tenantId="7" />
            )}
        </QueryClientProvider>,
    );

const masterRow = () => {
    const card = screen.getByTestId('case-handover-card');
    const row = card.querySelector<HTMLElement>('[data-feature-policy="caseHandoverEnabled"]');
    if (!row) throw new Error('Case handover master policy is missing');
    return within(row);
};

/** The round on/off button of the master. */
const currentMasterButton = () => masterRow().getByRole('button', { name: /: (Active|Inactive)/ });
/** The requirement lock of the master; absent where this level may not set one. */
const currentMasterLock = () => masterRow().getByRole('button', { name: /Make it (a requirement|adjustable)/ });

// The policy page can take several seconds to render under jsdom CI load.
const PAGE_RENDER = { timeout: 10_000 };

const masterButton = () => waitFor(currentMasterButton, PAGE_RENDER);
const masterLock = () => waitFor(currentMasterLock, PAGE_RENDER);

/** One click on the round button; it flips whatever the master currently is. */
const chooseMaster = async (enabled: boolean) => {
    const user = userEvent.setup();
    const button = await masterButton();
    expect(button).toHaveAttribute('aria-pressed', String(!enabled));
    await user.click(button);
};
/** One click on the lock; it flips whatever mode the master currently has. */
const toggleMasterMode = async () => {
    const user = userEvent.setup();
    await user.click(await masterLock());
};
const activatedText = (value: boolean) =>
    `: ${i18n.t(`tenants.permissions.policy.${value ? 'activated' : 'deactivated'}`)}`;

// The real policy containers, card, hooks and fetchData run together at this HTTP seam.
describe.each(['platform', 'tenant'] as const)('%s handover master ownership', (level) => {
    it('keeps mixed individual reason choices through master OFF, ON and a fresh mount', async () => {
        access.isSuperAdmin = level === 'platform';
        const mixed = [storedPolicies()[0], { ...storedPolicies()[1], enabled: false }];
        server.store.set('7', mixed);
        const view = mountPolicyPage(level);

        await chooseMaster(false);
        await waitFor(() => expect(server.master.value).toBe(false));
        await waitFor(() => expect(currentMasterButton()).toBeEnabled(), PAGE_RENDER);
        await chooseMaster(true);
        await waitFor(() => expect(server.master.value).toBe(true));
        await waitFor(() => expect(currentMasterButton()).toBeEnabled(), PAGE_RENDER);

        expect(server.canonicalWrites).toHaveLength(2);
        expect(
            server.requests.filter(({ method, url }) => method === 'PUT' && url.includes('/reason-policies')),
        ).toEqual([]);
        expect(server.store.get('7')).toEqual(mixed);
        view.unmount();
        mountPolicyPage(level);
        expect(await masterButton()).toHaveAccessibleName(expect.stringContaining(activatedText(true)));
        expect(server.store.get('7')?.map(({ enabled }) => enabled)).toEqual([true, false]);
    }, 60_000);

    it('rolls back a failed master write without any reason-policy writes', async () => {
        access.isSuperAdmin = level === 'platform';
        server.masterPutStatus = 500;
        const mixed = [storedPolicies()[0], { ...storedPolicies()[1], enabled: false }];
        server.store.set('7', mixed);
        mountPolicyPage(level);

        await chooseMaster(false);
        await waitFor(() => expect(server.canonicalWrites).toHaveLength(1));
        await waitFor(
            () => expect(currentMasterButton()).toHaveAccessibleName(expect.stringContaining(activatedText(true))),
            PAGE_RENDER,
        );
        expect(
            server.requests.filter(({ method, url }) => method === 'PUT' && url.includes('/reason-policies')),
        ).toEqual([]);
        expect(server.store.get('7')).toEqual(mixed);
        expect(server.master.value).toBe(true);
    });
});

describe('agency handover master HTTP boundary', () => {
    it.each([true, false])(
        'keeps parent value %s suggested, read-only and free of cross-scope saves',
        async (value) => {
            // Even an actor who can edit the tenant must not write it from the agency card.
            access.tenantUpdate = true;
            const onFeaturePolicyChange = vi.fn();
            render(
                <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                    <CaseHandoverCard
                        tenantId={7}
                        policyLevel="agency"
                        permissionPolicies={{ caseHandoverEnabled: { value, mode: 'SUGGESTED', inherited: true } }}
                        onFeaturePolicyChange={onFeaturePolicyChange}
                    />
                </QueryClientProvider>,
            );

            const master = await masterButton();
            expect(master).toBeDisabled();
            expect(master).toHaveAccessibleName(expect.stringContaining(activatedText(value)));
            // A Beratungsstelle only sees the parent's suggestion: no lock to turn it into a requirement.
            expect(masterRow().queryByRole('button', { name: /Make it (a requirement|adjustable)/ })).toBeNull();
            expect(await screen.findByText(/provider administration sets these rules/i)).toBeVisible();
            await userEvent.setup().click(master);
            expect(await clientConsentButton()).toBeDisabled();
            expect(screen.getByTestId('case-handover-template-input')).toHaveAttribute('readonly');
            expect(onFeaturePolicyChange).not.toHaveBeenCalled();
            expect(server.requests.every(({ method }) => method === 'GET')).toBe(true);
        },
    );
});

describe('independent master while reason HTTP authority is unavailable', () => {
    it.each(['tenant', 'agency'] as const)('keeps the loaded %s master and retries only reasons', async (level) => {
        server.reasonGetStatus = 500;
        const mixed = [storedPolicies()[0], { ...storedPolicies()[1], enabled: false }];
        server.store.set('7', mixed);
        const onFeaturePolicyChange = vi.fn();
        if (level === 'tenant') mountPolicyPage('tenant');
        else
            render(
                <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                    <CaseHandoverCard
                        tenantId={7}
                        policyLevel="agency"
                        permissionPolicies={{ caseHandoverEnabled: server.master }}
                        onFeaturePolicyChange={onFeaturePolicyChange}
                    />
                </QueryClientProvider>,
            );
        const alert = await screen.findByTestId('case-handover-card-error');
        expect(await masterButton()).toHaveAccessibleName(expect.stringContaining(activatedText(true)));
        if (level === 'agency') {
            expect(await masterButton()).toBeDisabled();
            expect(screen.getByText(/provider administration sets these rules/i)).toBeVisible();
        } else expect(await masterButton()).toBeEnabled();
        expect(screen.queryByRole('tablist', { name: /Handover reasons/i })).not.toBeInTheDocument();
        expect(alert).not.toHaveTextContent('private upstream failure body');
        server.reasonGetStatus = 200;
        await userEvent.setup().click(within(alert).getByRole('button', { name: /try again/i }));
        await screen.findByRole('tablist', { name: /Handover reasons/i });
        expect(screen.queryByTestId('case-handover-card-error')).not.toBeInTheDocument();
        expect(server.store.get('7')).toEqual(mixed);
        expect(server.requests.filter(({ method }) => method === 'PUT')).toEqual([]);
        expect(onFeaturePolicyChange).not.toHaveBeenCalled();
    });
    it.each([
        { value: true, mode: 'ENFORCED' },
        { value: false, mode: 'ENFORCED' },
        { value: true, mode: 'SUGGESTED' },
        { value: false, mode: 'SUGGESTED' },
    ] as const)(
        'saves canonical $value / $mode through the round button and the lock without reason writes during reason GET failure',
        async ({ value, mode }) => {
            server.reasonGetStatus = 500;
            // Start from the opposite of both decisions, so reaching the target takes both buttons.
            server.master = { value: !value, mode: mode === 'ENFORCED' ? 'SUGGESTED' : 'ENFORCED', inherited: false };
            const mixed = [storedPolicies()[0], { ...storedPolicies()[1], enabled: false }];
            server.store.set('7', mixed);
            mountPolicyPage('tenant');
            await screen.findByTestId('case-handover-card-error');

            await chooseMaster(value);
            await waitFor(() => expect(server.canonicalWrites).toHaveLength(1));
            expect(server.master).toMatchObject({ value, mode: mode === 'ENFORCED' ? 'SUGGESTED' : 'ENFORCED' });
            await waitFor(() => expect(currentMasterButton()).toBeEnabled(), PAGE_RENDER);

            await toggleMasterMode();
            await waitFor(() => expect(server.canonicalWrites).toHaveLength(2));
            expect(server.master).toMatchObject({ value, mode });
            expect(
                server.requests.filter(({ method, url }) => method === 'PUT' && url.includes('/reason-policies')),
            ).toEqual([]);
            expect(server.store.get('7')).toEqual(mixed);
        },
    );
});

describe.each(['platform', 'tenant'] as const)('canonical %s reason rules', (level) => {
    function setup() {
        access.isSuperAdmin = level === 'platform';
        const policy = <T,>(value: T) => ({ value, mode: 'SUGGESTED', inherited: level === 'tenant' });
        const code = 'COUNSELLOR_ON_HOLIDAY';
        let reason = {
            code,
            labels: policy({ de: 'Geplant verhindert' }),
            enabled: policy(true),
            accessAllowed: policy(true),
            clientConsent: { ...policy('OPT_OUT'), silent: false },
            clientConsentRequired: policy(false),
            approvalRoles: policy([]),
            clientNotificationTemplates: policy<Record<string, string>>({ en: 'Before {{newAdvisor}}' }),
            explanationLevel: policy('OPTIONAL'),
        };
        const requests: string[] = [];
        const payloads: string[][] = [];
        const baseline = reason;
        const other = { ...reason, code: 'COUNSELLOR_LEFT' };
        let failure = 0;
        let release: () => void = () => {};

        vi.stubGlobal(
            'fetch',
            vi.fn(async (request: Request) => {
                const url = new URL(request.url);
                const platform = level === 'platform';
                if (!url.pathname.endsWith(platform ? '/controls' : '/7/permission-policies'))
                    return Response.json({ id: 7, settings: {} });
                if (request.method === 'PUT') {
                    requests.push(url.pathname);
                    const body = await request.json();
                    payloads.push(Object.keys(body.caseHandoverPolicies.reasons));
                    if (failure) {
                        const status = failure;
                        failure = 0;
                        await new Promise<void>((resolve) => {
                            release = resolve;
                        });
                        return new Response(null, { status });
                    }
                    reason = body.caseHandoverPolicies.reasons[code];
                    if (!platform && reason.clientConsent.inherited) {
                        reason = { ...reason, clientConsent: baseline.clientConsent };
                    }
                }
                const defaults = { caseHandoverEnabled: policy(true) };
                return Response.json({
                    ...(platform
                        ? { permissionsPageEnabled: true, permissionPolicies: defaults }
                        : { tenantId: 7, policies: defaults }),
                    caseSharing: { mode: policy('CASE_HANDOVER') },
                    caseHandoverPolicies: { reasons: { [code]: reason, [other.code]: other } },
                });
            }),
        );
        const page = mountPolicyPage(level);
        const open = async () => {
            const heading = await screen.findByRole('button', { name: /Sharing cases|Share cases/i }, PAGE_RENDER);
            if (heading.getAttribute('aria-expanded') === 'false') await userEvent.click(heading);
            await userEvent.click(await screen.findByRole('tab', { name: /Planned/i }));
            await userEvent.click(screen.getByRole('tab', { name: 'English' }));
            return screen.getByTestId('case-handover-template-input');
        };
        return {
            page,
            open,
            current: () => reason,
            payloads,
            requests,
            fail: (status: number) => {
                failure = status;
            },
            release: () => release(),
        };
    }
    it.each([400, 403, 500])(
        'retains the last edit across a delayed %s and retries only this reason',
        async (status) => {
            const store = setup();
            const input = await store.open();
            const english = screen.getByRole('tab', { name: 'English' });
            english.focus();
            await userEvent.keyboard('{Home}');
            expect(screen.getByRole('tab', { name: 'German' })).toHaveFocus();
            await userEvent.keyboard('{ArrowRight}');
            expect(english).toHaveFocus();
            store.fail(status);
            await userEvent.clear(input);
            const alternative = screen.getByRole('button', { name: /^Team counselling:/i });
            await userEvent.click(alternative);
            await waitFor(() => expect(store.payloads).toHaveLength(1));
            expect(alternative).toBeDisabled();
            store.release();
            const alert = await screen.findByTestId('case-handover-save-error');
            expect(alert).toHaveTextContent(
                new Map([
                    [400, /rejected/i],
                    [403, /not allowed/i],
                ]).get(status) ?? /not saved/i,
            );
            expect(input).toHaveValue('');
            expect(alternative).toBeDisabled();
            await userEvent.click(within(alert).getByRole('button', { name: /try again/i }));
            await waitFor(() => expect(alternative).toBeEnabled());
            expect(store.payloads).toEqual([['COUNSELLOR_ON_HOLIDAY'], ['COUNSELLOR_ON_HOLIDAY']]);
            expect(store.current().clientNotificationTemplates.value).toEqual({});
            store.page.unmount();
            mountPolicyPage(level);
            expect(await store.open()).toHaveValue('');
        },
        20000,
    );
    it('reflects both saved choices on the closed buttons for planned absence', async () => {
        const { open, current } = setup();
        await open();
        await userEvent.click(await clientConsentButton());
        await userEvent.click(screen.getByRole('button', { name: 'Inform only' }));
        await waitFor(() => expect(current().clientConsent).toMatchObject({ value: 'NONE', silent: false }));
        const informed = await screen.findByRole('button', { name: /Choose how.*Inform only/i });
        expect(informed.querySelector('[data-icon]')).toHaveAttribute('data-icon', 'inform');
        expect(screen.getByTestId('case-handover-template-input')).toBeVisible();

        const explanation = await screen.findByRole('button', { name: /Choose explanation requirement.*Optional/i });
        await waitFor(() => expect(explanation).toBeEnabled());
        await userEvent.click(explanation);
        await userEvent.click(screen.getByRole('button', { name: 'Required' }));
        await waitFor(() => expect(current().explanationLevel).toMatchObject({ value: 'REQUIRED' }));
        const required = await screen.findByRole('button', { name: /Choose explanation requirement.*Required/i });
        expect(required.querySelector('[data-icon]')).toHaveAttribute('data-icon', 'switch-on');
        expect(screen.getByText(/before sending the request/)).toBeVisible();
    });

    it('saves the planned absence template in the right scope and reads it back without changing consent', async () => {
        const { open, current, page, requests } = setup();
        const input = await open();
        expect(input).toHaveValue('Before {{newAdvisor}}');
        expect(input).toBeEnabled();
        await userEvent.click(input);
        await userEvent.type(input, '!');
        await userEvent.tab();
        await waitFor(() => expect(current().clientNotificationTemplates.value.en).toBe('Before {{newAdvisor}}!'));

        expect(current().clientConsent).toMatchObject({ value: 'OPT_OUT', mode: 'SUGGESTED' });
        if (level === 'tenant') {
            expect(current().clientConsent.inherited).toBe(true);
            expect(current().clientNotificationTemplates.inherited).toBe(false);
        }
        expect(requests).toEqual([
            expect.stringMatching(
                level === 'platform' ? /tenantadmin\/controls$/ : /tenantadmin\/7\/permission-policies$/,
            ),
        ]);
        page.unmount();
        const reopened = mountPolicyPage(level);
        expect(await open()).toHaveValue('Before {{newAdvisor}}!');
        await userEvent.click(await clientConsentButton());
        await userEvent.click(screen.getByRole('button', { name: 'Silent handover' }));
        await waitFor(() => expect(current().clientConsent).toMatchObject({ value: 'NONE', silent: true }));
        expect(current().clientConsentRequired).toMatchObject({ value: false, mode: 'SUGGESTED' });
        expect(current().approvalRoles.value).toEqual([]);
        expect(current().clientNotificationTemplates.value.en).toBe('Before {{newAdvisor}}!');
        reopened.unmount();
        mountPolicyPage(level);
        const toggle = await screen.findByRole('button', { name: /Sharing cases/i }, PAGE_RENDER);
        if (toggle.getAttribute('aria-expanded') === 'false') await userEvent.click(toggle);
        await userEvent.click(await screen.findByRole('tab', { name: /Planned/i }));
        expect(await clientConsentButton()).toHaveAccessibleName(/Silent handover/);
        expect((await clientConsentButton()).querySelector('[data-icon]')).toHaveAttribute('data-icon', 'silent');
        expect(screen.queryByTestId('case-handover-template-input')).toBeNull();
        if (level === 'tenant') {
            await userEvent.click(screen.getByRole('button', { name: /advice seeker: Use platform setting/i }));
            await waitFor(() => expect(current().clientConsent.inherited).toBe(true));
            expect(current().clientConsentRequired.inherited).toBe(true);
            expect(current().approvalRoles).toMatchObject({ inherited: true });
            expect(
                await screen.findByRole(
                    'button',
                    { name: /Advice seeker.*Choose how.*Immediately, can object/i },
                    PAGE_RENDER,
                ),
            ).toBeEnabled();
            expect(await screen.findByTestId('case-handover-template-input')).toHaveValue('Before {{newAdvisor}}!');
        }
    }, 25000);
});
