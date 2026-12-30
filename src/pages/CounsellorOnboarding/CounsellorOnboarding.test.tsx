import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { OnboardingFieldError } from '../../api/onboardingFieldError';
import {
    CounsellorOnboardingClient,
    CounsellorOnboardingInviteDTO,
    InviteLinkError,
} from '../../api/counsellorOnboarding/counsellorOnboarding';
import { CounsellorOnboarding } from './CounsellorOnboarding';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string) => key,
        i18n: { language: 'de' },
    }),
}));

const mocks = vi.hoisted(() => ({
    fetchData: vi.fn(),
}));

vi.mock('../../api/fetchData', async () => {
    const actual = await vi.importActual<typeof import('../../api/fetchData')>('../../api/fetchData');

    return {
        ...actual,
        fetchData: mocks.fetchData,
    };
});

vi.mock('../../appConfig', async (original) => ({
    ...(await original<typeof import('../../appConfig')>()),
    appURL: 'https://counselling.example.test/',
}));
afterEach(() => vi.unstubAllGlobals());

const INVITE: CounsellorOnboardingInviteDTO = {
    onboardingPurpose: 'INVITE',
    agencyIdAllocationMode: 'EXISTING',
    recipientEmail: 'lena@tenant.example',
    firstName: 'Lena',
    lastName: 'Beispiel',
    tenantId: 21,
    agencyId: 5,
    departmentId: 12,
    topics: [
        { id: 12, name: 'Familienberatung' },
        { id: 13, name: 'Schuldnerberatung' },
    ],
    availableTopics: [
        { id: 12, name: 'Familienberatung' },
        { id: 13, name: 'Schuldnerberatung' },
        { id: 14, name: 'Suchtberatung' },
    ],
    expiresAt: null,
};

/** Opens the "+" menu and adds one topic. */
const addTopic = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
    await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.topics.add' }));
    await user.click(await screen.findByRole('menuitem', { name }));
};

/** Removes a selected topic chip via its trailing x. */
const removeTopic = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
    const chip = screen.getByText(name).closest('[data-testid="input-chip"]')!;
    await user.click(within(chip).getByRole('button'));
};

const createClient = (overrides: Partial<CounsellorOnboardingClient> = {}): CounsellorOnboardingClient => ({
    getOnboardingInvite: vi.fn().mockResolvedValue(INVITE),
    registerCounsellor: vi.fn().mockResolvedValue({
        consultantId: 'consultant-1',
        phase: 'PENDING_2FA_ACTIVATION',
        twoFactor: { secret: 'SECRET234567ABCDEFG', qrCodeBase64: null },
    }),
    activateTwoFactor: vi.fn().mockResolvedValue(undefined),
    uploadOnboardingPicture: vi.fn().mockResolvedValue(undefined),
    setOnboardingPictureVisibility: vi.fn().mockResolvedValue(undefined),
    ...overrides,
});

const PHOTO = () => new File(['photo-bytes'], 'me.png', { type: 'image/png' });
const LoginDestination = () => <h1>Sign in{useLocation().search}</h1>;

const renderFlow = (client: CounsellorOnboardingClient, token = 'raw-token') =>
    render(
        <MemoryRouter>
            <CounsellorOnboarding inviteToken={token} client={client} />
        </MemoryRouter>,
    );

describe('CounsellorOnboarding', () => {
    it('resumes at the standard email choice and completes only after invitation-scoped verification', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                phase: 'PENDING_2FA_ACTIVATION',
                twoFactor: { secret: null, qrCodeBase64: null, methods: ['EMAIL', 'APP'], defaultMethod: 'EMAIL' },
            }),
            sendTwoFactorEmail: vi.fn().mockResolvedValue(undefined),
        });
        const user = userEvent.setup();
        renderFlow(client);
        expect(await screen.findByRole('radio', { name: 'twoFactorAuth.activate.radio.label.email' })).toBeChecked();
        await user.click(screen.getByRole('button', { name: 'twoFactorSetup.email.send' }));
        await waitFor(() => expect(client.sendTwoFactorEmail).toHaveBeenCalledWith('raw-token'));
        expect(screen.queryByTestId('onboarding-done')).not.toBeInTheDocument();
        await user.type(await screen.findByLabelText('twoFactorSetup.otp.label'), '123456');
        await user.click(screen.getByRole('button', { name: 'twoFactorSetup.submit' }));
        expect(await screen.findByTestId('onboarding-done')).toBeInTheDocument();
        expect(client.activateTwoFactor).toHaveBeenCalledWith('raw-token', '123456', 'EMAIL');
        expect(client.registerCounsellor).not.toHaveBeenCalled();
    });

    const submit = () => screen.getByRole('button', { name: 'counsellorOnboarding.submit' });

    it.each(['COUNSELLOR', 'AGENCY_ADMIN'] as const)(
        '%s sets only the existing account password',
        async (targetRole) => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    targetRole,
                    onboardingPurpose: 'EXISTING_ACCOUNT_SETUP',
                }),
            });
            mocks.fetchData.mockResolvedValue({ phase: 'COMPLETED' });
            const user = userEvent.setup();
            renderFlow(client);

            // Preserve the existing consultant policy: an eight-character valid password works.
            await user.type(await screen.findByLabelText('tenantOnboarding.account.password'), 'Aa1!bbbbbbbbbbbb');
            await user.type(screen.getByLabelText('tenantOnboarding.account.repeatPassword'), 'Aa1!bbbbbbbbbbbb');
            expect(screen.queryByLabelText('cards.advisorAccount.username')).not.toBeInTheDocument();
            expect(screen.queryByRole('heading', { name: 'cards.personalInfo.title' })).not.toBeInTheDocument();
            expect(screen.queryByRole('heading', { name: 'cards.focusTopics.title' })).not.toBeInTheDocument();
            await user.click(screen.getByRole('button', { name: 'accountSetup.submit' }));

            expect(await screen.findByText('accountSetup.success')).toBeInTheDocument();
            expect(mocks.fetchData).toHaveBeenCalledWith(
                expect.objectContaining({
                    url: expect.stringContaining('/raw-token/setup'),
                    skipAuth: true,
                    bodyData: JSON.stringify({ password: 'Aa1!bbbbbbbbbbbb' }),
                }),
            );
            expect(client.registerCounsellor).not.toHaveBeenCalled();
            expect(client.activateTwoFactor).not.toHaveBeenCalled();
        },
    );

    it('keeps normal completion for an existing agency-admin identity joining an existing centre', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                targetRole: 'AGENCY_ADMIN',
                // Existing-account purpose must never inherit a founding continuation.
                agencyIdAllocationMode: 'AUTO',
                agencyExists: true,
                onboardingPurpose: 'EXISTING_ACCOUNT_SETUP',
            }),
        });
        mocks.fetchData.mockResolvedValue({ phase: 'COMPLETED' });
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={['/invite']}>
                <Routes>
                    <Route path="/invite" element={<CounsellorOnboarding inviteToken="raw-token" client={client} />} />
                    <Route path="/admin/login" element={<LoginDestination />} />
                </Routes>
            </MemoryRouter>,
        );
        await user.type(await screen.findByLabelText('tenantOnboarding.account.password'), 'Aa1!bbbbbbbbbbbb');
        await user.type(screen.getByLabelText('tenantOnboarding.account.repeatPassword'), 'Aa1!bbbbbbbbbbbb');
        await user.click(screen.getByRole('button', { name: 'accountSetup.submit' }));
        await user.click(await screen.findByRole('button', { name: 'tenantOnboarding.done.toLogin' }));
        expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
        expect(client.registerCounsellor).not.toHaveBeenCalled();
    });

    it('shows the one-time-password hint instead of the generic error on a 400 (Admin#1207)', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, onboardingPurpose: 'EXISTING_ACCOUNT_SETUP' }),
        });
        mocks.fetchData.mockRejectedValue(
            new Response(JSON.stringify({ message: 'Choose a password different from the initial password' }), {
                status: 400,
            }),
        );
        const user = userEvent.setup();
        renderFlow(client);
        await user.type(await screen.findByLabelText('tenantOnboarding.account.password'), 'Aa1!bbbbbbbbbbbb');
        await user.type(screen.getByLabelText('tenantOnboarding.account.repeatPassword'), 'Aa1!bbbbbbbbbbbb');
        await user.click(screen.getByRole('button', { name: 'accountSetup.submit' }));
        // A rejected password is field-level hint text under the password, not a pop-up.
        expect(await screen.findByText('accountSetup.passwordUnchanged')).toBeInTheDocument();
        expect(screen.queryByTestId('snackbar')).not.toBeInTheDocument();
        expect(screen.queryByText('accountSetup.serviceError')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'accountSetup.submit' })).toBeEnabled();
    });

    it('never enters public TOTP from an incomplete setup response', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, onboardingPurpose: 'EXISTING_ACCOUNT_SETUP' }),
        });
        mocks.fetchData.mockResolvedValue({ phase: 'PENDING_2FA_ACTIVATION' });
        const before = mocks.fetchData.mock.calls.length;
        const user = userEvent.setup();
        renderFlow(client);
        await user.type(await screen.findByLabelText('tenantOnboarding.account.password'), 'Aa1!bbbbbbbbbbbb');
        await user.type(screen.getByLabelText('tenantOnboarding.account.repeatPassword'), 'Aa1!bbbbbbbbbbbb');
        await user.click(screen.getByRole('button', { name: 'accountSetup.submit' }));
        expect(await screen.findByTestId('snackbar')).toHaveTextContent('accountSetup.serviceError');
        expect(screen.queryByTestId('onboarding-done')).not.toBeInTheDocument();
        expect(mocks.fetchData.mock.calls.length - before).toBe(1);
        expect(client.activateTwoFactor).not.toHaveBeenCalled();
        expect(client.registerCounsellor).not.toHaveBeenCalled();
    });

    it('does not apply an old token setup response to a different counsellor account link', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn(async (token: string) => ({
                ...INVITE,
                recipientEmail: `${token}@example.org`,
                onboardingPurpose: 'EXISTING_ACCOUNT_SETUP' as const,
            })),
        });
        let complete: (value: { phase: string }) => void = () => undefined;
        mocks.fetchData.mockImplementation(
            () =>
                new Promise((resolve) => {
                    complete = resolve;
                }),
        );
        const user = userEvent.setup();
        const view = render(
            <MemoryRouter>
                <CounsellorOnboarding inviteToken="first" client={client} />
            </MemoryRouter>,
        );
        await user.type(await screen.findByLabelText('tenantOnboarding.account.password'), 'Aa1!bbbbbbbbbbbb');
        await user.type(screen.getByLabelText('tenantOnboarding.account.repeatPassword'), 'Aa1!bbbbbbbbbbbb');
        await user.click(screen.getByRole('button', { name: 'accountSetup.submit' }));
        view.rerender(
            <MemoryRouter>
                <CounsellorOnboarding inviteToken="second" client={client} />
            </MemoryRouter>,
        );
        await screen.findByText('second@example.org');
        await act(async () => {
            complete({ phase: 'COMPLETED' });
        });
        expect(screen.queryByTestId('onboarding-done')).not.toBeInTheDocument();
        expect(screen.getByLabelText('tenantOnboarding.account.password')).toBeInTheDocument();
        expect(client.registerCounsellor).not.toHaveBeenCalled();
    });

    it('clears the previous setup password and error when another counsellor account link is opened', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn(async (token: string) => ({
                ...INVITE,
                recipientEmail: `${token}@example.org`,
                onboardingPurpose: 'EXISTING_ACCOUNT_SETUP' as const,
            })),
        });
        mocks.fetchData.mockRejectedValue(new Response(null, { status: 502 }));
        const user = userEvent.setup();
        const view = render(
            <MemoryRouter>
                <CounsellorOnboarding inviteToken="first" client={client} />
            </MemoryRouter>,
        );
        await user.type(await screen.findByLabelText('tenantOnboarding.account.password'), 'Aa1!bbbbbbbbbbbb');
        await user.type(screen.getByLabelText('tenantOnboarding.account.repeatPassword'), 'Aa1!bbbbbbbbbbbb');
        await user.click(screen.getByRole('button', { name: 'accountSetup.submit' }));
        await screen.findByTestId('snackbar');
        view.rerender(
            <MemoryRouter>
                <CounsellorOnboarding inviteToken="second" client={client} />
            </MemoryRouter>,
        );
        await screen.findByText('second@example.org');
        expect(screen.getByLabelText('tenantOnboarding.account.password')).toHaveValue('');
        expect(screen.getByLabelText('tenantOnboarding.account.repeatPassword')).toHaveValue('');
        expect(screen.queryByTestId('snackbar')).not.toBeInTheDocument();
        expect(screen.queryByTestId('onboarding-done')).not.toBeInTheDocument();
    });

    it('renders one flat form — every group on screen, no cards, no step flow', async () => {
        renderFlow(createClient());

        expect(await screen.findByTestId('counsellor-onboarding-form')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'cards.advisorAccount.title' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'cards.personalInfo.title' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'cards.avatarName.title' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'cards.focusTopics.title' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'cards.actions.next' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'cards.actions.back' })).not.toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: 'counsellorOnboarding.submit' })).toHaveLength(1);
    });

    it('registers with every collected value from the single form', async () => {
        const client = createClient();
        const user = userEvent.setup();
        renderFlow(client);

        // Account: the invited email is prefilled and not editable.
        expect(await screen.findByLabelText('cards.advisorAccount.email')).toHaveValue('lena@tenant.example');
        expect(screen.getByLabelText('cards.advisorAccount.email')).toBeDisabled();
        await user.type(screen.getByLabelText('cards.advisorAccount.username'), 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');

        // Person: names come from the invite, read-only.
        expect(screen.getByLabelText('cards.personalInfo.firstName')).toHaveValue('Lena');
        expect(screen.getByLabelText('cards.personalInfo.firstName')).toBeDisabled();
        await user.type(screen.getByLabelText('cards.personalInfo.position'), 'Leitung');

        // The avatar grid is #1046/#1047; the own-picture upload is its own section (#1049).
        expect(screen.getByRole('heading', { name: 'counsellorOnboarding.picture.title' })).toBeInTheDocument();
        await user.type(screen.getByLabelText('cards.avatarName.publicName'), 'Lena');
        // The initials tile mirrors the public display name as it is typed.
        await user.click(screen.getByRole('radio', { name: 'counselor.avatar.initials' }));
        await user.type(screen.getByLabelText('cards.avatarName.internalName'), 'Lena B.');

        // The coverage arrives preselected as chips; one is removed via its x,
        // a further tenant topic is added via the "+" menu.
        expect(screen.getAllByTestId('input-chip')).toHaveLength(2);
        expect(screen.queryByTestId('wizard-submit-hint')).not.toBeInTheDocument();
        await removeTopic(user, 'Schuldnerberatung');
        await addTopic(user, 'Suchtberatung');
        await user.click(submit());

        await waitFor(() =>
            expect(client.registerCounsellor).toHaveBeenCalledWith('raw-token', {
                account: { username: 'lena_b', password: 'SecurePassword1!' },
                person: { salutation: undefined, position: 'Leitung', title: undefined },
                names: { publicName: 'Lena', internalDisplayName: 'Lena B.' },
                avatar: { kind: 'INITIALS' },
                topicIds: [12, 14],
            }),
        );

        // The mandatory 2FA step follows the registration.
        expect(await screen.findByText('counsellorOnboarding.twoFactor.title')).toBeInTheDocument();
    });

    it('sends the chosen motif, and no avatar block at all when nothing was picked', async () => {
        const client = createClient();
        const user = userEvent.setup();
        renderFlow(client);

        await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        // t is mocked to the raw key, so every motif tile shares one label — take the first.
        await user.click(screen.getAllByRole('radio', { name: 'counselor.avatar.motif' })[0]);
        await user.click(submit());

        await waitFor(() =>
            expect(client.registerCounsellor).toHaveBeenCalledWith(
                'raw-token',
                expect.objectContaining({ avatar: { kind: 'ICON', id: expect.any(String) } }),
            ),
        );
    });

    describe('icon and name suggested by the inviting admin (#1274)', () => {
        const suggested = { avatarKind: 'ICON', avatarId: 'owl', displayName: 'Maria B.' };

        it('opens with the suggested icon and name filled in, and registers them unchanged', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, ...suggested }),
            });
            const user = userEvent.setup();
            renderFlow(client);

            await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'maria_b');
            await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
            expect(screen.getByLabelText('cards.avatarName.publicName')).toHaveValue('Maria B.');
            expect(screen.getByRole('button', { name: 'counsellorOnboarding.avatar.change' })).toBeInTheDocument();
            await user.click(submit());

            await waitFor(() =>
                expect(client.registerCounsellor).toHaveBeenCalledWith(
                    'raw-token',
                    expect.objectContaining({
                        avatar: { kind: 'ICON', id: 'owl' },
                        names: expect.objectContaining({ publicName: 'Maria B.' }),
                    }),
                ),
            );
        });

        it('"Ändern" opens the popup; "Abbrechen" keeps the suggestion, "Übernehmen" replaces it', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, ...suggested }),
            });
            const user = userEvent.setup();
            renderFlow(client);

            await user.click(await screen.findByRole('button', { name: 'counsellorOnboarding.avatar.change' }));
            await user.click((await screen.findAllByRole('radio', { name: 'counselor.avatar.motif' }))[1]);
            await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.avatar.cancel' }));
            await waitFor(() =>
                expect(
                    screen.queryByRole('button', { name: 'counsellorOnboarding.avatar.cancel' }),
                ).not.toBeInTheDocument(),
            );

            await user.type(screen.getByLabelText('cards.advisorAccount.username'), 'maria_b');
            await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
            await user.click(submit());
            await waitFor(() =>
                expect(client.registerCounsellor).toHaveBeenCalledWith(
                    'raw-token',
                    expect.objectContaining({ avatar: { kind: 'ICON', id: 'owl' } }),
                ),
            );
        });

        it('shows the open picker and empty name as before when nothing was suggested', async () => {
            renderFlow(createClient());

            expect(await screen.findByLabelText('cards.avatarName.publicName')).toHaveValue('');
            expect(
                screen.queryByRole('button', { name: 'counsellorOnboarding.avatar.change' }),
            ).not.toBeInTheDocument();
            expect(screen.getAllByRole('radio', { name: 'counselor.avatar.motif' }).length).toBeGreaterThan(0);
        });
    });

    it('omits the avatar entirely when the invitee picks nothing', async () => {
        const client = createClient();
        const user = userEvent.setup();
        renderFlow(client);

        await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        await user.click(submit());

        await waitFor(() => expect(client.registerCounsellor).toHaveBeenCalled());
        const [, request] = (client.registerCounsellor as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(request).not.toHaveProperty('avatar');
    });

    it('does not register while required fields are missing and shows the hint instead', async () => {
        const client = createClient();
        const user = userEvent.setup();
        renderFlow(client);

        await screen.findByLabelText('cards.advisorAccount.email');
        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
        // Enter on a field submits the form — the gate must hold there too.
        await user.type(screen.getByLabelText('cards.advisorAccount.username'), '{Enter}');

        expect(client.registerCounsellor).not.toHaveBeenCalled();
        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
    });

    it('applies the shared credential policy with field-specific errors before registering', async () => {
        const client = createClient();
        const user = userEvent.setup();
        renderFlow(client);

        // Username with an uppercase letter and a dot — valid for nothing in
        // this product; the admin form rejects it and so must the form here.
        await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'Lena.B');
        expect(screen.getByText('message.error.username.format')).toBeInTheDocument();

        // One character short of the 16-character rule, otherwise complete.
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'Abcdefghij1234!');
        expect(screen.getByText('message.error.password.minLength')).toBeInTheDocument();
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), '5');
        expect(screen.queryByText('message.error.password.minLength')).not.toBeInTheDocument();
        expect(screen.queryByText('message.error.password.policy')).not.toBeInTheDocument();

        // Long enough but missing upper case, digit and special character.
        await user.clear(screen.getByLabelText('cards.advisorAccount.password'));
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'passwordpassword');
        expect(screen.getByText('message.error.password.policy')).toBeInTheDocument();

        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), '{Enter}');

        expect(client.registerCounsellor).not.toHaveBeenCalled();
        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
    });

    it('offers the tenant topics and asks for the agency name when the invite creates a new agency', async () => {
        // Reserved (AUTO) Beratungsstellen-ID: the agency does not exist yet, so
        // there is no coverage — the invitee names the agency and picks its
        // topics from the tenant's active topics instead of being stuck.
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                agencyId: 13,
                departmentId: null,
                agencyExists: false,
                topics: [],
                availableTopics: [
                    { id: 21, name: 'Familienberatung' },
                    { id: 22, name: 'Suchtberatung' },
                ],
            }),
        });
        const user = userEvent.setup();
        renderFlow(client);

        await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        expect(screen.getByRole('heading', { name: 'counsellorOnboarding.agency.title' })).toBeInTheDocument();
        expect(screen.getByText('counsellorOnboarding.topics.chooseHint')).toBeInTheDocument();

        // Nothing is preselected without coverage; topics alone do not unlock
        // the submit — the new agency needs a name.
        expect(screen.queryByTestId('input-chip')).not.toBeInTheDocument();
        await addTopic(user, 'Suchtberatung');
        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
        await user.type(screen.getByLabelText('counsellorOnboarding.agency.name'), 'Beratungsstelle Nord');
        expect(screen.queryByTestId('wizard-submit-hint')).not.toBeInTheDocument();
        await user.click(submit());

        await waitFor(() =>
            expect(client.registerCounsellor).toHaveBeenCalledWith('raw-token', {
                account: { username: 'lena_b', password: 'SecurePassword1!' },
                person: { salutation: undefined, position: undefined, title: undefined },
                names: { publicName: undefined, internalDisplayName: undefined },
                topicIds: [22],
                agency: { name: 'Beratungsstelle Nord' },
            }),
        );
    });

    it('allows only one topic when founding a centre under the platform policy', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                agencyExists: false,
                oneTopicPerAgencyEnabled: true,
                departmentId: null,
                topics: [],
            }),
        });
        const user = userEvent.setup();
        renderFlow(client);
        await screen.findByLabelText('cards.advisorAccount.username');
        await addTopic(user, 'Familienberatung');
        expect(screen.getByRole('button', { name: 'counsellorOnboarding.topics.add' })).toBeDisabled();
        // antd keeps a closed dropdown mounted and marks it `ant-dropdown-hidden`. The unit setup
        // injects no antd CSS, so that class, not computed style, is what says the menu is closed.
        await waitFor(() => {
            const menu = screen.queryByRole('menu');
            if (menu) {
                expect(menu.closest('.ant-dropdown')).toHaveClass('ant-dropdown-hidden');
            }
        });
        await user.click(within(screen.getAllByTestId('input-chip')[0]).getByRole('button'));
        expect(screen.getByRole('button', { name: 'counsellorOnboarding.topics.add' })).toBeEnabled();
        await addTopic(user, 'Schuldnerberatung');
        expect(screen.getAllByTestId('input-chip')).toHaveLength(1);
    });

    it('retains a stale multi-topic draft after a policy rejection so the invitee can correct it', async () => {
        const register = vi
            .fn()
            .mockRejectedValueOnce(new Error('ONE_TOPIC_PER_AGENCY'))
            .mockResolvedValue({ consultantId: 'consultant-1', phase: 'COMPLETED', twoFactor: null });
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, agencyExists: false }),
            registerCounsellor: register,
        });
        const user = userEvent.setup();
        renderFlow(client);
        await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        await user.type(screen.getByLabelText('counsellorOnboarding.agency.name'), 'New centre');
        await user.click(submit());
        expect(await screen.findByTestId('wizard-topic-policy-error')).toHaveTextContent(
            'message.error.ONE_TOPIC_PER_AGENCY',
        );
        expect(screen.getAllByTestId('input-chip')).toHaveLength(2);
        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
        await user.click(within(screen.getAllByTestId('input-chip')[0]).getByRole('button'));
        expect(screen.queryByTestId('wizard-submit-hint')).not.toBeInTheDocument();
        await user.click(submit());
        await waitFor(() =>
            expect(register).toHaveBeenLastCalledWith('raw-token', expect.objectContaining({ topicIds: [13] })),
        );
    });

    it('keeps the legacy centre topic picker unrestricted by the new-centre policy', async () => {
        const client = createClient({
            getOnboardingInvite: vi
                .fn()
                .mockResolvedValue({ ...INVITE, agencyExists: true, oneTopicPerAgencyEnabled: true }),
        });
        const user = userEvent.setup();
        renderFlow(client);
        await screen.findByLabelText('cards.advisorAccount.username');
        expect(screen.getAllByTestId('input-chip')).toHaveLength(2);
        await addTopic(user, 'Suchtberatung');
        expect(screen.getAllByTestId('input-chip')).toHaveLength(3);
    });

    describe('topic permission', () => {
        const fillAccount = async (user: ReturnType<typeof userEvent.setup>) => {
            await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'lena_b');
            await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        };
        const topicChip = (name: string) => screen.getByRole('checkbox', { name });
        const registeredTopics = (client: CounsellorOnboardingClient) =>
            vi.mocked(client.registerCounsellor).mock.calls[0][1].topicIds;

        it('CREATE keeps the "+" to add further topics of the Träger', async () => {
            renderFlow(
                createClient({
                    getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, topicPermission: 'CREATE' }),
                }),
            );

            expect(await screen.findByRole('button', { name: 'counsellorOnboarding.topics.add' })).toBeInTheDocument();
        });

        it('SELECT_EXISTING without agency topics says so, even when the Träger has other topics', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    topics: [],
                    topicPermission: 'SELECT_EXISTING',
                    availableTopics: [{ id: 30, name: 'Suchtberatung' }],
                }),
            });
            renderFlow(client);

            expect(await screen.findByTestId('wizard-topics-none')).toBeInTheDocument();
            expect(screen.queryByTestId('wizard-agency-topics')).not.toBeInTheDocument();
        });

        it('SELECT_EXISTING offers only the agency topics as toggles — no "+"', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    topicPermission: 'SELECT_EXISTING',
                    availableTopics: [],
                }),
            });
            const user = userEvent.setup();
            renderFlow(client);
            await fillAccount(user);

            expect(screen.queryByRole('button', { name: 'counsellorOnboarding.topics.add' })).not.toBeInTheDocument();
            expect(screen.getByText('counsellorOnboarding.topics.selectExistingHint')).toBeInTheDocument();
            // The assigned department arrives selected; a further agency topic is added by toggling.
            expect(topicChip('Familienberatung')).toBeChecked();
            expect(topicChip('Schuldnerberatung')).not.toBeChecked();
            await user.click(topicChip('Schuldnerberatung'));

            // At least one topic: deselecting everything leaves an item open.
            await user.click(topicChip('Familienberatung'));
            await user.click(topicChip('Schuldnerberatung'));
            expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();

            await user.click(topicChip('Schuldnerberatung'));
            await user.click(submit());
            await waitFor(() => expect(registeredTopics(client)).toEqual([13]));
        });

        it('NONE with an assigned department shows it fixed', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    topicPermission: 'NONE',
                    topics: [{ id: 12, name: 'Familienberatung' }],
                    availableTopics: [],
                }),
            });
            const user = userEvent.setup();
            renderFlow(client);
            await fillAccount(user);

            expect(screen.queryByRole('button', { name: 'counsellorOnboarding.topics.add' })).not.toBeInTheDocument();
            expect(screen.getByText('counsellorOnboarding.topics.fixedHint')).toBeInTheDocument();
            expect(topicChip('Familienberatung')).toBeChecked();
            expect(topicChip('Familienberatung')).toBeDisabled();

            await user.click(submit());
            await waitFor(() => expect(registeredTopics(client)).toEqual([12]));
        });

        it('NONE without an assigned department lets the person pick exactly one agency topic', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    departmentId: null,
                    topicPermission: 'NONE',
                    availableTopics: [],
                }),
            });
            const user = userEvent.setup();
            renderFlow(client);
            await fillAccount(user);

            expect(screen.getByText('counsellorOnboarding.topics.pickOneHint')).toBeInTheDocument();
            expect(topicChip('Familienberatung')).not.toBeChecked();
            expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();

            await user.click(topicChip('Familienberatung'));
            await user.click(topicChip('Schuldnerberatung'));
            expect(topicChip('Familienberatung')).not.toBeChecked();
            expect(topicChip('Schuldnerberatung')).toBeChecked();

            await user.click(submit());
            await waitFor(() => expect(registeredTopics(client)).toEqual([13]));
        });

        it('a single agency topic is preselected and fixed without the "+"', async () => {
            renderFlow(
                createClient({
                    getOnboardingInvite: vi.fn().mockResolvedValue({
                        ...INVITE,
                        departmentId: null,
                        topicPermission: 'SELECT_EXISTING',
                        topics: [{ id: 13, name: 'Schuldnerberatung' }],
                        availableTopics: [],
                    }),
                }),
            );

            const chip = await screen.findByRole('checkbox', { name: 'Schuldnerberatung' });
            expect(chip).toBeChecked();
            expect(chip).toBeDisabled();
            expect(screen.queryByRole('button', { name: 'counsellorOnboarding.topics.add' })).not.toBeInTheDocument();
        });
    });

    it('explains an invite without any selectable topic instead of a silently dead submit', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                departmentId: null,
                agencyExists: true,
                topics: [],
                availableTopics: [],
            }),
        });
        renderFlow(client);

        expect(await screen.findByTestId('wizard-topics-none')).toHaveTextContent('counsellorOnboarding.topics.none');
        expect(screen.queryByRole('button', { name: 'counsellorOnboarding.topics.add' })).not.toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'counsellorOnboarding.agency.title' })).not.toBeInTheDocument();
        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
    });

    it('resumes a consumed-but-2FA-pending link directly at the 2FA step', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                phase: 'PENDING_2FA_ACTIVATION',
                twoFactor: { secret: 'STOREDSECRET', qrCodeBase64: null },
            }),
        });
        renderFlow(client);

        expect(await screen.findByText('counsellorOnboarding.twoFactor.title')).toBeInTheDocument();
        expect(client.registerCounsellor).not.toHaveBeenCalled();
    });

    it('renders the terminal link-error state for a dead link', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockRejectedValue(new InviteLinkError('EXPIRED')),
        });
        renderFlow(client);

        expect(await screen.findByTestId('link-error-expired')).toBeInTheDocument();
    });

    it('renders a retry for transient load failures instead of a dead end', async () => {
        const failingThenOk = vi.fn().mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce(INVITE);
        const client = createClient({ getOnboardingInvite: failingThenOk });
        const user = userEvent.setup();
        renderFlow(client);

        expect(await screen.findByTestId('onboarding-load-error')).toBeInTheDocument();
        // This view blocks the invitee after an async failure: it is announced, as in the tenant flow.
        expect(within(screen.getByTestId('onboarding-load-error')).getByRole('alert')).toHaveTextContent(
            'counsellorOnboarding.loadError.description',
        );
        await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.loadError.retry' }));

        expect(await screen.findByTestId('counsellor-onboarding-form')).toBeInTheDocument();
    });

    it('skips the 2FA step and finishes when the invite gate was waived', async () => {
        const client = createClient({
            registerCounsellor: vi
                .fn()
                .mockResolvedValue({ consultantId: 'consultant-1', phase: 'COMPLETED', twoFactor: null }),
        });
        const user = userEvent.setup();
        renderFlow(client);

        await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        // Coverage is preselected — nothing else to pick.
        await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.submit' }));

        expect(await screen.findByTestId('onboarding-done')).toBeInTheDocument();
        expect(screen.getByText('cards.success.title')).toBeInTheDocument();
        // The notes textarea is deliberately absent — no backend channel exists (#997 design gap).
        expect(screen.queryByLabelText('cards.success.notes')).not.toBeInTheDocument();
    });

    describe('#1049 picture step', () => {
        // The invite coverage arrives preselected, so credentials are all that is still required.
        const fillRequired = async (user: ReturnType<typeof userEvent.setup>) => {
            await user.type(await screen.findByLabelText('cards.advisorAccount.username'), 'lena_b');
            await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
            await waitFor(() => expect(screen.queryByTestId('wizard-submit-hint')).not.toBeInTheDocument());
        };

        it('offers the picture step, with the publish switch hidden until a photo is chosen', async () => {
            const user = userEvent.setup();
            renderFlow(createClient());

            expect(
                await screen.findByRole('heading', { name: 'counsellorOnboarding.picture.title' }),
            ).toBeInTheDocument();
            expect(
                screen.queryByRole('switch', { name: 'cards.avatarName.ownPictureInternalOnly' }),
            ).not.toBeInTheDocument();

            await user.upload(screen.getByTestId('consultant-picture-input'), PHOTO());

            // Internal only is the default: switched on until the counsellor decides otherwise.
            const toggle = await screen.findByRole('switch', { name: 'cards.avatarName.ownPictureInternalOnly' });
            expect(toggle).toBeChecked();
            expect(screen.getByText('counselor.picture.visibility.internalHint')).toBeInTheDocument();
        });

        it('stores an internal photo after registration and never publishes it', async () => {
            const client = createClient();
            const user = userEvent.setup();
            renderFlow(client);

            await fillRequired(user);
            await user.upload(screen.getByTestId('consultant-picture-input'), PHOTO());
            await user.click(submit());

            await waitFor(() => expect(client.uploadOnboardingPicture).toHaveBeenCalledTimes(1));
            expect(client.setOnboardingPictureVisibility).not.toHaveBeenCalled();
            expect(client.registerCounsellor).toHaveBeenCalledTimes(1);
            expect(vi.mocked(client.registerCounsellor).mock.invocationCallOrder[0]).toBeLessThan(
                vi.mocked(client.uploadOnboardingPicture).mock.invocationCallOrder[0],
            );
            expect(await screen.findByText('counsellorOnboarding.twoFactor.title')).toBeInTheDocument();
        });

        it('publishes the photo only when the counsellor asked for it', async () => {
            const client = createClient();
            const user = userEvent.setup();
            renderFlow(client);

            await fillRequired(user);
            await user.upload(screen.getByTestId('consultant-picture-input'), PHOTO());
            await user.click(screen.getByRole('switch', { name: 'cards.avatarName.ownPictureInternalOnly' }));
            expect(screen.getByText('counselor.picture.visibility.publicHint')).toBeInTheDocument();
            await user.click(submit());

            await waitFor(() => expect(client.setOnboardingPictureVisibility).toHaveBeenCalledWith('raw-token', false));
        });

        it('sends no photo call at all when none was chosen', async () => {
            const client = createClient();
            const user = userEvent.setup();
            renderFlow(client);

            await fillRequired(user);
            await user.click(submit());

            expect(await screen.findByText('counsellorOnboarding.twoFactor.title')).toBeInTheDocument();
            expect(client.uploadOnboardingPicture).not.toHaveBeenCalled();
            expect(client.setOnboardingPictureVisibility).not.toHaveBeenCalled();
        });

        it('keeps the created account when the virus check is unavailable, and names that cause', async () => {
            const client = createClient({
                uploadOnboardingPicture: vi.fn().mockRejectedValue(new Error('PICTURE_SCAN_UNAVAILABLE')),
            });
            const user = userEvent.setup();
            renderFlow(client);

            await fillRequired(user);
            await user.upload(screen.getByTestId('consultant-picture-input'), PHOTO());
            await user.click(submit());

            // The 2FA step still follows: a refused photo never costs the invitee their account.
            expect(await screen.findByText('counsellorOnboarding.twoFactor.title')).toBeInTheDocument();
            expect(await screen.findByTestId('wizard-picture-notice')).toHaveTextContent(
                'counsellorOnboarding.picture.scanUnavailableFailed',
            );
            expect(screen.queryByTestId('wizard-registration-error')).not.toBeInTheDocument();
        });

        it('reports any other refused photo with the general notice', async () => {
            const client = createClient({
                uploadOnboardingPicture: vi.fn().mockRejectedValue(new Error('PICTURE_REJECTED')),
            });
            const user = userEvent.setup();
            renderFlow(client);

            await fillRequired(user);
            await user.upload(screen.getByTestId('consultant-picture-input'), PHOTO());
            await user.click(submit());

            expect(await screen.findByTestId('wizard-picture-notice')).toHaveTextContent(
                'counsellorOnboarding.picture.uploadFailed',
            );
        });

        it('reports a photo that was stored but could not be published', async () => {
            const client = createClient({
                setOnboardingPictureVisibility: vi.fn().mockRejectedValue(new Error('nope')),
            });
            const user = userEvent.setup();
            renderFlow(client);

            await fillRequired(user);
            await user.upload(screen.getByTestId('consultant-picture-input'), PHOTO());
            await user.click(screen.getByRole('switch', { name: 'cards.avatarName.ownPictureInternalOnly' }));
            await user.click(submit());

            expect(await screen.findByTestId('wizard-picture-notice')).toHaveTextContent(
                'counsellorOnboarding.picture.visibilityFailed',
            );
        });

        it('refuses an unsupported file locally, without sending anything', async () => {
            const client = createClient();
            // applyAccept: false reproduces a browser that let a wrong type through the picker —
            // the component's own guard, not the accept attribute, must be what refuses it.
            const user = userEvent.setup({ applyAccept: false });
            renderFlow(client);

            await fillRequired(user);
            await user.upload(
                await screen.findByTestId('consultant-picture-input'),
                new File(['<svg/>'], 'me.svg', { type: 'image/svg+xml' }),
            );

            expect(await screen.findByRole('alert')).toHaveTextContent('counselor.picture.error.unsupportedType');
            expect(
                screen.queryByRole('switch', { name: 'cards.avatarName.ownPictureInternalOnly' }),
            ).not.toBeInTheDocument();
            await user.click(submit());
            await waitFor(() => expect(client.registerCounsellor).toHaveBeenCalled());
            expect(client.uploadOnboardingPicture).not.toHaveBeenCalled();
        });
    });
});

describe('CounsellorOnboarding — agency admin, "Berät auch"', () => {
    const AGENCY_ADMIN_INVITE: CounsellorOnboardingInviteDTO = {
        ...INVITE,
        targetRole: 'AGENCY_ADMIN',
        alsoCounsellor: true,
        topicPermission: 'CREATE',
    };
    const submit = () => screen.getByRole('button', { name: 'counsellorOnboarding.submit' });
    const alsoCounsellorSwitch = () =>
        screen.getByRole('switch', { name: 'counsellorOnboarding.alsoCounsellor.label' });
    const fillAccount = async (user: ReturnType<typeof userEvent.setup>) => {
        // The trace checks the collected credentials, not per-keystroke rendering.
        await user.click(await screen.findByLabelText('cards.advisorAccount.username'));
        await user.paste('oskar_b');
        await user.click(screen.getByLabelText('cards.advisorAccount.password'));
        await user.paste('SecurePassword1!');
    };

    it("shows the inviter's preset as a switch and sends it on register (on: topics like a counsellor)", async () => {
        const client = createClient({ getOnboardingInvite: vi.fn().mockResolvedValue(AGENCY_ADMIN_INVITE) });
        const user = userEvent.setup();
        renderFlow(client);

        expect(await screen.findByText('counsellorOnboarding.agencyAdminTitle')).toBeInTheDocument();
        expect(alsoCounsellorSwitch()).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByRole('heading', { name: 'cards.focusTopics.title' })).toBeInTheDocument();

        await fillAccount(user);
        await user.click(submit());

        await waitFor(() => expect(client.registerCounsellor).toHaveBeenCalledTimes(1));
        expect(client.registerCounsellor).toHaveBeenCalledWith(
            'raw-token',
            expect.objectContaining({ alsoCounsellor: true, topicIds: [12, 13] }),
        );
    });

    it('toggles "Berät auch" when the visible label text is clicked', async () => {
        const client = createClient({ getOnboardingInvite: vi.fn().mockResolvedValue(AGENCY_ADMIN_INVITE) });
        const user = userEvent.setup();
        renderFlow(client);
        await screen.findByText('counsellorOnboarding.agencyAdminTitle');

        // The visible text is hidden from assistive tech (the switch carries the name), so find it by its node.
        const visibleLabel = screen
            .getAllByText('counsellorOnboarding.alsoCounsellor.label')
            .find((node) => node.getAttribute('aria-hidden') === 'true') as HTMLElement;
        await user.click(visibleLabel);

        expect(alsoCounsellorSwitch()).toHaveAttribute('aria-checked', 'false');
    });

    it('with "Berät auch" off: no topic step, no counsellor profile, registers as agency admin only', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({ ...AGENCY_ADMIN_INVITE, alsoCounsellor: false }),
        });
        const user = userEvent.setup();
        renderFlow(client);

        expect(
            await screen.findByRole('switch', { name: 'counsellorOnboarding.alsoCounsellor.label' }),
        ).toHaveAttribute('aria-checked', 'false');
        expect(screen.queryByRole('heading', { name: 'cards.focusTopics.title' })).not.toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'cards.avatarName.title' })).not.toBeInTheDocument();

        await fillAccount(user);
        expect(screen.queryByTestId('wizard-submit-hint')).not.toBeInTheDocument();
        await user.click(submit());

        await waitFor(() => expect(client.registerCounsellor).toHaveBeenCalledTimes(1));
        const request = (client.registerCounsellor as ReturnType<typeof vi.fn>).mock.calls[0][1];
        expect(request.alsoCounsellor).toBe(false);
        expect(request.topicIds).toEqual([]);
        expect(request.avatar).toBeUndefined();
    });

    it('lets the invitee change the preset: switching on brings the topics back and they are required', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...AGENCY_ADMIN_INVITE,
                alsoCounsellor: false,
                topics: [],
                availableTopics: [{ id: 14, name: 'Suchtberatung' }],
            }),
        });
        const user = userEvent.setup();
        renderFlow(client);

        await fillAccount(user);
        expect(screen.queryByTestId('wizard-submit-hint')).not.toBeInTheDocument();

        await user.click(alsoCounsellorSwitch());
        expect(alsoCounsellorSwitch()).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByRole('heading', { name: 'cards.focusTopics.title' })).toBeInTheDocument();
        // No topic picked yet: counselling needs one.
        expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();

        await addTopic(user, 'Suchtberatung');
        await user.click(submit());
        await waitFor(() =>
            expect(client.registerCounsellor).toHaveBeenCalledWith(
                'raw-token',
                expect.objectContaining({ alsoCounsellor: true, topicIds: [14] }),
            ),
        );
    });

    it.each(['COMPLETED', 'PENDING_2FA_ACTIVATION'] as const)(
        'keeps normal completion when a new BST-admin account joins an existing centre after %s',
        async (phase) => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...AGENCY_ADMIN_INVITE,
                    agencyExists: true,
                    alsoCounsellor: false,
                }),
                registerCounsellor: vi.fn().mockResolvedValue({
                    consultantId: 'joined-admin',
                    phase,
                    twoFactor: { secret: 'SECRET234567ABCDEFG', qrCodeBase64: null },
                }),
            });
            const user = userEvent.setup();
            render(
                <MemoryRouter initialEntries={['/invite']}>
                    <Routes>
                        <Route
                            path="/invite"
                            element={<CounsellorOnboarding inviteToken="raw-token" client={client} />}
                        />
                        <Route path="/admin/login" element={<LoginDestination />} />
                    </Routes>
                </MemoryRouter>,
            );
            await fillAccount(user);
            expect(screen.queryByLabelText('counsellorOnboarding.agency.name')).not.toBeInTheDocument();
            await user.click(submit());
            if (phase === 'PENDING_2FA_ACTIVATION') {
                await user.type(await screen.findByLabelText('twoFactorSetup.otp.label'), '123456');
                await user.click(screen.getByRole('button', { name: 'twoFactorSetup.submit' }));
            }
            expect(await screen.findByText('cards.success.subtitle')).toBeInTheDocument();
            expect(screen.queryByText('counsellorOnboarding.agencySetup.subtitle')).not.toBeInTheDocument();
            await user.click(screen.getByRole('button', { name: 'cards.success.finish' }));
            expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
            expect(client.registerCounsellor).toHaveBeenCalledWith(
                'raw-token',
                expect.objectContaining({ account: { username: 'oskar_b', password: 'SecurePassword1!' } }),
            );
            expect(vi.mocked(client.registerCounsellor).mock.calls[0][1].agency).toBeUndefined();
        },
    );

    it.each([
        ['COUNSELLOR', 'AUTO'],
        ['AGENCY_ADMIN', 'EXISTING'],
        ['AGENCY_ADMIN', null],
        ['AGENCY_ADMIN', undefined],
    ] as const)(
        'keeps normal completion for a resumed %s with allocation origin %s',
        async (targetRole, allocationMode) => {
            const assign = vi.fn();
            vi.stubGlobal('location', { assign });
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    targetRole,
                    agencyIdAllocationMode: allocationMode,
                    agencyExists: true,
                    phase: 'PENDING_2FA_ACTIVATION',
                    twoFactor: { secret: 'SECRET234567ABCDEFG', qrCodeBase64: null },
                }),
            });
            const user = userEvent.setup();
            render(
                <MemoryRouter initialEntries={['/invite']}>
                    <Routes>
                        <Route
                            path="/invite"
                            element={<CounsellorOnboarding inviteToken="raw-token" client={client} />}
                        />
                        <Route path="/admin/login" element={<LoginDestination />} />
                    </Routes>
                </MemoryRouter>,
            );
            await user.type(await screen.findByLabelText('twoFactorSetup.otp.label'), '123456');
            await user.click(screen.getByRole('button', { name: 'twoFactorSetup.submit' }));
            await user.click(await screen.findByRole('button', { name: 'cards.success.finish' }));
            if (targetRole === 'COUNSELLOR') {
                expect(assign).toHaveBeenCalledExactlyOnceWith('https://counselling.example.test/login');
                expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
            } else {
                expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
                expect(assign).not.toHaveBeenCalled();
            }
            expect(client.registerCounsellor).not.toHaveBeenCalled();
        },
    );

    // A founding admin must give the new agency a topic, or its queued counsellors have nothing to pick.
    describe('founding a new agency', () => {
        const FOUNDING_INVITE: CounsellorOnboardingInviteDTO = {
            ...AGENCY_ADMIN_INVITE,
            agencyIdAllocationMode: 'MANUAL',
            agencyExists: false,
            topics: [],
            availableTopics: [{ id: 14, name: 'Suchtberatung' }],
        };
        const nameAgency = async (user: ReturnType<typeof userEvent.setup>) => {
            await user.click(screen.getByLabelText('counsellorOnboarding.agency.name'));
            await user.paste('Suchtberatung Nord');
        };

        it.each([
            ['AUTO', 'COMPLETED'],
            ['AUTO', 'PENDING_2FA_ACTIVATION'],
            ['MANUAL', 'COMPLETED'],
            ['MANUAL', 'PENDING_2FA_ACTIVATION'],
        ] as const)('guides the %s founding admin to the agency profile after %s', async (allocationMode, phase) => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...FOUNDING_INVITE,
                    alsoCounsellor: false,
                    agencyIdAllocationMode: allocationMode,
                }),
                registerCounsellor: vi.fn().mockResolvedValue({
                    consultantId: 'founder',
                    phase,
                    twoFactor: { secret: 'SECRET234567ABCDEFG', qrCodeBase64: null },
                }),
            });
            const user = userEvent.setup();
            render(
                <MemoryRouter initialEntries={['/invite']}>
                    <Routes>
                        <Route
                            path="/invite"
                            element={<CounsellorOnboarding inviteToken="raw-token" client={client} />}
                        />
                        <Route path="/admin/login" element={<LoginDestination />} />
                    </Routes>
                </MemoryRouter>,
            );
            await fillAccount(user);
            await nameAgency(user);
            await addTopic(user, 'Suchtberatung');
            await user.click(submit());
            if (phase === 'PENDING_2FA_ACTIVATION') {
                await user.type(await screen.findByLabelText('twoFactorSetup.otp.label'), '123456');
                await user.click(screen.getByRole('button', { name: 'twoFactorSetup.submit' }));
            }
            expect(await screen.findByText('counsellorOnboarding.agencySetup.subtitle')).toBeInTheDocument();
            await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.agencySetup.finish' }));
            expect(await screen.findByRole('heading', { name: 'Sign in?agencySetupId=5' })).toBeInTheDocument();
        });

        it.each(['AUTO', 'MANUAL'] as const)(
            'retains the %s agency next step when OTP resumes after the agency was created',
            async (allocationMode) => {
                const client = createClient({
                    getOnboardingInvite: vi.fn().mockResolvedValue({
                        ...FOUNDING_INVITE,
                        agencyIdAllocationMode: allocationMode,
                        agencyExists: true,
                        phase: 'PENDING_2FA_ACTIVATION',
                        twoFactor: { secret: 'SECRET234567ABCDEFG', qrCodeBase64: null },
                    }),
                });
                const user = userEvent.setup();
                render(
                    <MemoryRouter initialEntries={['/invite']}>
                        <Routes>
                            <Route
                                path="/invite"
                                element={<CounsellorOnboarding inviteToken="raw-token" client={client} />}
                            />
                            <Route path="/admin/login" element={<LoginDestination />} />
                        </Routes>
                    </MemoryRouter>,
                );
                await user.type(await screen.findByLabelText('twoFactorSetup.otp.label'), '123456');
                await user.click(screen.getByRole('button', { name: 'twoFactorSetup.submit' }));
                expect(
                    await screen.findByRole('button', {
                        name: 'counsellorOnboarding.agencySetup.finish',
                    }),
                ).toBeInTheDocument();
                await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.agencySetup.finish' }));
                expect(await screen.findByRole('heading', { name: 'Sign in?agencySetupId=5' })).toBeInTheDocument();
                expect(client.registerCounsellor).not.toHaveBeenCalled();
            },
        );

        it('without counselling still requires one topic for the agency and sends it', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({ ...FOUNDING_INVITE, alsoCounsellor: false }),
            });
            const user = userEvent.setup();
            renderFlow(client);

            await fillAccount(user);
            await nameAgency(user);
            // No counsellor profile, but the topic step stays — it is the agency's.
            expect(screen.queryByRole('heading', { name: 'cards.avatarName.title' })).not.toBeInTheDocument();
            expect(screen.getByText('counsellorOnboarding.topics.agencyTopicsHint')).toBeInTheDocument();
            expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();

            await addTopic(user, 'Suchtberatung');
            expect(screen.queryByTestId('wizard-submit-hint')).not.toBeInTheDocument();
            await user.click(submit());

            await waitFor(() => expect(client.registerCounsellor).toHaveBeenCalledTimes(1));
            expect(client.registerCounsellor).toHaveBeenCalledWith(
                'raw-token',
                expect.objectContaining({
                    alsoCounsellor: false,
                    topicIds: [14],
                    agency: { name: 'Suchtberatung Nord' },
                }),
            );
            // The topics are the agency's; the founder still gets no counsellor profile.
            const request = (client.registerCounsellor as ReturnType<typeof vi.fn>).mock.calls[0][1];
            expect(request.person).toEqual({});
            expect(request.names).toEqual({});
            expect(request.avatar).toBeUndefined();
        });

        it('asks before "Berät auch" goes off; "Doch selbst beraten" keeps it on', async () => {
            const client = createClient({ getOnboardingInvite: vi.fn().mockResolvedValue(FOUNDING_INVITE) });
            const user = userEvent.setup();
            renderFlow(client);

            await user.click(await screen.findByRole('switch', { name: 'counsellorOnboarding.alsoCounsellor.label' }));
            const dialog = await screen.findByRole('dialog');
            expect(within(dialog).getByText('counsellorOnboarding.alsoCounsellorOff.title')).toBeInTheDocument();
            expect(within(dialog).getByText('counsellorOnboarding.alsoCounsellorOff.body')).toBeInTheDocument();

            await user.click(
                within(dialog).getByRole('button', { name: 'counsellorOnboarding.alsoCounsellorOff.keep' }),
            );
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(alsoCounsellorSwitch()).toHaveAttribute('aria-checked', 'true');
        });

        it('"Ja, nur Admin" turns it off and the topic step stays mandatory', async () => {
            const client = createClient({ getOnboardingInvite: vi.fn().mockResolvedValue(FOUNDING_INVITE) });
            const user = userEvent.setup();
            renderFlow(client);

            await fillAccount(user);
            await nameAgency(user);
            await user.click(alsoCounsellorSwitch());
            await user.click(
                await screen.findByRole('button', { name: 'counsellorOnboarding.alsoCounsellorOff.confirm' }),
            );
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(alsoCounsellorSwitch()).toHaveAttribute('aria-checked', 'false');
            expect(screen.getByRole('heading', { name: 'cards.focusTopics.title' })).toBeInTheDocument();
            expect(screen.getByTestId('wizard-submit-hint')).toBeInTheDocument();
        });

        it('an existing agency switches off without asking', async () => {
            const client = createClient({ getOnboardingInvite: vi.fn().mockResolvedValue(AGENCY_ADMIN_INVITE) });
            const user = userEvent.setup();
            renderFlow(client);

            await user.click(await screen.findByRole('switch', { name: 'counsellorOnboarding.alsoCounsellor.label' }));
            expect(alsoCounsellorSwitch()).toHaveAttribute('aria-checked', 'false');
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });
    });

    it('treats an agency admin who counsels as CREATE, whatever topic level the invite carries', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({ ...AGENCY_ADMIN_INVITE, topicPermission: 'NONE' }),
        });
        renderFlow(client);

        // The "+" of CREATE, not the fixed agency chips of NONE (backend: agency admins always CREATE).
        expect(await screen.findByRole('button', { name: 'counsellorOnboarding.topics.add' })).toBeInTheDocument();
        expect(screen.queryByTestId('wizard-agency-topics')).not.toBeInTheDocument();
    });

    it('a counsellor invite shows no switch and sends no alsoCounsellor', async () => {
        const client = createClient();
        const user = userEvent.setup();
        renderFlow(client);

        await fillAccount(user);
        expect(
            screen.queryByRole('switch', { name: 'counsellorOnboarding.alsoCounsellor.label' }),
        ).not.toBeInTheDocument();
        await user.click(submit());
        await waitFor(() => expect(client.registerCounsellor).toHaveBeenCalledTimes(1));
        expect((client.registerCounsellor as ReturnType<typeof vi.fn>).mock.calls[0][1]).not.toHaveProperty(
            'alsoCounsellor',
        );
    });
});

describe('registration completion login destinations', () => {
    it.each([
        { targetRole: 'COUNSELLOR' as const, alsoCounsellor: true },
        { targetRole: 'AGENCY_ADMIN' as const, alsoCounsellor: false },
        { targetRole: 'AGENCY_ADMIN' as const, alsoCounsellor: true },
    ])(
        'keeps $targetRole (alsoCounsellor=$alsoCounsellor) on the correct login and guide',
        async ({ targetRole, alsoCounsellor }) => {
            const assign = vi.fn();
            vi.stubGlobal('location', { assign });
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    targetRole,
                    alsoCounsellor,
                    phase: 'PENDING_2FA_ACTIVATION',
                    twoFactor: { secret: 'SECRET234567ABCDEFG', qrCodeBase64: null },
                }),
            });
            const user = userEvent.setup();
            render(
                <MemoryRouter initialEntries={['/invite']}>
                    <Routes>
                        <Route
                            path="/invite"
                            element={<CounsellorOnboarding inviteToken="raw-token" client={client} />}
                        />
                        <Route path="/admin/login" element={<h1>Admin sign in</h1>} />
                    </Routes>
                </MemoryRouter>,
            );
            await user.type(await screen.findByLabelText('twoFactorSetup.otp.label'), '123456');
            await user.click(screen.getByRole('button', { name: 'twoFactorSetup.submit' }));
            const agencyAdmin = targetRole === 'AGENCY_ADMIN';
            expect(
                await screen.findByText(`registrationGuide.${agencyAdmin ? 'agencyAdmin' : 'counsellor'}.features.1`),
            ).toBeInTheDocument();
            await user.click(
                screen.getByRole('button', {
                    name: 'cards.success.finish',
                }),
            );
            if (agencyAdmin) {
                expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
                expect(assign).not.toHaveBeenCalled();
            } else {
                expect(assign).toHaveBeenCalledExactlyOnceWith('https://counselling.example.test/login');
                expect(screen.queryByRole('heading', { name: 'Admin sign in' })).not.toBeInTheDocument();
            }
        },
    );
});

it.each(['COUNSELLOR', 'AGENCY_ADMIN'] as const)(
    'keeps an existing %s account on its own login after password setup',
    async (targetRole) => {
        const assign = vi.fn();
        vi.stubGlobal('location', { assign });
        mocks.fetchData.mockResolvedValue({ phase: 'COMPLETED' });
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                targetRole,
                onboardingPurpose: 'EXISTING_ACCOUNT_SETUP',
            }),
        });
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={['/invite']}>
                <Routes>
                    <Route path="/invite" element={<CounsellorOnboarding inviteToken="raw-token" client={client} />} />
                    <Route path="/admin/login" element={<h1>Admin sign in</h1>} />
                </Routes>
            </MemoryRouter>,
        );
        await user.type(await screen.findByLabelText('tenantOnboarding.account.password'), 'Aa1!bbbbbbbbbbbb');
        await user.type(screen.getByLabelText('tenantOnboarding.account.repeatPassword'), 'Aa1!bbbbbbbbbbbb');
        await user.click(screen.getByRole('button', { name: 'accountSetup.submit' }));
        expect(await screen.findByText('accountSetup.success')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'tenantOnboarding.done.toLogin' }));
        if (targetRole === 'COUNSELLOR') {
            expect(assign).toHaveBeenCalledExactlyOnceWith('https://counselling.example.test/login');
            expect(screen.queryByRole('heading', { name: 'Admin sign in' })).not.toBeInTheDocument();
        } else {
            expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
            expect(assign).not.toHaveBeenCalled();
        }
        expect(client.registerCounsellor).not.toHaveBeenCalled();
    },
);

describe('CounsellorOnboarding server default', () => {
    it('passes the supported server APP default to the shared setup', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                phase: 'PENDING_2FA_ACTIVATION',
                twoFactor: {
                    secret: 'SECRET234567ABCDEFG',
                    qrCodeBase64: null,
                    methods: ['EMAIL', 'APP'],
                    defaultMethod: 'APP',
                },
            }),
            sendTwoFactorEmail: vi.fn().mockResolvedValue(undefined),
        });
        renderFlow(client);
        expect(await screen.findByRole('radio', { name: 'twoFactorAuth.activate.radio.label.app' })).toBeChecked();
        expect(screen.getByTestId('totp-secret')).toBeInTheDocument();
    });
});

it('passes EMAIL-only resume capabilities from a counsellor invitation', async () => {
    const client = createClient({
        getOnboardingInvite: vi.fn().mockResolvedValue({
            ...INVITE,
            phase: 'PENDING_2FA_ACTIVATION',
            twoFactor: { secret: null, qrCodeBase64: null, methods: ['EMAIL'], defaultMethod: 'EMAIL' },
        }),
        sendTwoFactorEmail: vi.fn().mockResolvedValue(undefined),
    });
    renderFlow(client);
    expect(await screen.findByRole('radio', { name: 'twoFactorAuth.activate.radio.label.email' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'twoFactorAuth.activate.radio.label.app' })).not.toBeInTheDocument();
});

describe('CounsellorOnboarding: a refused username', () => {
    it('is said once, on its field, which gets the keyboard', async () => {
        const client = createClient({
            registerCounsellor: vi.fn().mockRejectedValue(new OnboardingFieldError('USERNAME_NOT_AVAILABLE')),
        });
        const user = userEvent.setup();
        renderFlow(client);
        const username = await screen.findByLabelText('cards.advisorAccount.username');
        await user.type(username, 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.submit' }));

        await waitFor(() => expect(username).toHaveFocus());
        expect(screen.getAllByText('message.error.USERNAME_NOT_AVAILABLE')).toHaveLength(1);
        expect(screen.queryByTestId('wizard-field-error')).not.toBeInTheDocument();
    });
});

describe('CounsellorOnboarding: a username edited while registration runs', () => {
    it('does not carry the refusal of the old value', async () => {
        let reject!: (error: Error) => void;
        const client = createClient({
            registerCounsellor: vi.fn(
                () =>
                    new Promise<never>((_resolve, fail) => {
                        reject = fail;
                    }),
            ),
        });
        const user = userEvent.setup();
        renderFlow(client);
        const username = await screen.findByLabelText('cards.advisorAccount.username');
        await user.type(username, 'lena_b');
        await user.type(screen.getByLabelText('cards.advisorAccount.password'), 'SecurePassword1!');
        await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.submit' }));
        await waitFor(() => expect(client.registerCounsellor).toHaveBeenCalled());

        await user.type(username, '2');
        await act(async () => reject(new OnboardingFieldError('USERNAME_NOT_AVAILABLE')));

        expect(screen.queryByText('message.error.USERNAME_NOT_AVAILABLE')).not.toBeInTheDocument();
        expect(username).toHaveValue('lena_b2');
    });
});

describe('CounsellorOnboarding: submitting with required fields empty', () => {
    it('moves from the submit button to the first missing field', async () => {
        const client = createClient();
        const user = userEvent.setup();
        renderFlow(client);
        const username = await screen.findByLabelText('cards.advisorAccount.username');

        await user.click(screen.getByRole('button', { name: 'counsellorOnboarding.submit' }));

        await waitFor(() => expect(username).toHaveFocus());
        expect(client.registerCounsellor).not.toHaveBeenCalled();
    });
});
