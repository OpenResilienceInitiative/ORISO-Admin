import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, fn, screen, waitFor } from 'storybook/test';
import type { AccountInviteDTO } from '../../../api/accountInvites/accountInvites';
import { InviteProgressBoard } from '../../../pages/Links/inviteProgress/InviteProgressBoard';
import { M3Button } from '../../M3Button';
import { ProductTourAdapter, type ProductTourAdapterProps } from '../ProductTourAdapter';
import { ProductTourTooltip } from '../ProductTourTooltip';
import { tenantAdminsTour } from './tenantAdminTours';

const exampleInvite: AccountInviteDTO = {
    id: 1,
    targetRole: 'TENANT_ADMIN',
    tenantId: 12,
    recipientEmail: 'alex.beispiel@example.invalid',
    firstName: 'Alex',
    lastName: 'Beispiel',
    agencyId: null,
    departmentId: null,
    provisioningStatus: null,
    inviteStatus: 'EMAIL_SENT',
    emailVerificationStatus: 'PENDING',
    emailDeliveryStatus: 'SENT',
    twoFactorStatus: 'NOT_REQUIRED',
    accessGateStatus: 'BLOCKED_INVITE',
    progressPhase: 'INVITED',
    expiresAt: '2026-12-11T09:00:00Z',
    acceptedAt: null,
    revokedAt: null,
    supersededAt: null,
    twoFactorWaivedBy: null,
    twoFactorWaivedAt: null,
    twoFactorWaiverReason: null,
    createDate: '2026-12-04T09:00:00Z',
};

const noop = () => {};
type StepId = 'form' | 'invite-form' | 'progress' | 'done';

const PracticeFlow = ({
    step,
    onLiveWrite,
    onTerminalStatus,
}: {
    step: StepId;
    onLiveWrite: () => void;
    onTerminalStatus: NonNullable<ProductTourAdapterProps['onTerminalStatus']>;
}) => {
    const steps = tenantAdminsTour.steps.filter(({ id }) => id === step || id === 'done');
    const target = steps[0]?.target;
    return (
        <>
            <main data-tour-page style={{ padding: 20 }}>
                {step === 'form' || step === 'invite-form' ? (
                    <form
                        data-tour-target={target}
                        onSubmit={(event) => {
                            event.preventDefault();
                            onLiveWrite();
                        }}
                    >
                        <label htmlFor="live-invite-address">
                            E-Mail
                            <input id="live-invite-address" type="email" defaultValue="test@example.invalid" />
                        </label>
                        <M3Button type="submit" variant="filled">
                            {step === 'form' ? 'Speichern' : 'Senden'}
                        </M3Button>
                    </form>
                ) : (
                    <InviteProgressBoard
                        invites={[exampleInvite]}
                        loading={false}
                        targetRole="TENANT_ADMIN"
                        selectedIds={[]}
                        onSelectionChange={noop}
                        isRowSelectable={() => true}
                        onResend={onLiveWrite}
                        onCopyLink={noop}
                        onDelete={onLiveWrite}
                    />
                )}
            </main>
            <ProductTourAdapter
                tour={{ ...tenantAdminsTour, steps }}
                active
                tooltipComponent={ProductTourTooltip}
                followUpLabelKey={tenantAdminsTour.followUp?.labelKey}
                onTerminalStatus={onTerminalStatus}
            />
        </>
    );
};

const meta = {
    component: PracticeFlow,
    parameters: { layout: 'fullscreen' },
    args: { step: 'form', onLiveWrite: fn(), onTerminalStatus: fn() },
} satisfies Meta<typeof PracticeFlow>;
export default meta;
type Story = StoryObj<typeof meta>;

const protectLiveForm =
    (practiceLabel: string): NonNullable<Story['play']> =>
    async ({ args, canvasElement, userEvent }) => {
        const exercise = await screen.findByRole('button', { name: practiceLabel });
        const liveWrite = await waitFor(() => {
            const control = canvasElement.querySelector<HTMLButtonElement>('[data-tour-page] button[type="submit"]');
            if (!control) throw new Error('Missing live write control');
            return control;
        });

        exercise.focus();
        await userEvent.tab();
        expect(liveWrite).not.toHaveFocus();
        exercise.focus();
        liveWrite.focus();
        expect(exercise).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await screen.findByTestId('tenant-admin-practice-form');
        expect(args.onLiveWrite).not.toHaveBeenCalled();

        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByTestId('tenant-admin-practice-form')).not.toBeInTheDocument());
        await waitFor(() => expect(screen.getByRole('button', { name: practiceLabel })).toBeVisible());
        expect(args.onLiveWrite).not.toHaveBeenCalled();
    };

export const CreateAccountKeyboard: Story = {
    play: protectLiveForm('Anlegen üben'),
};

export const InviteByEmailKeyboard: Story = {
    args: { step: 'invite-form' },
    play: protectLiveForm('Einladen üben'),
};

export const InvitationProgress: Story = {
    args: { step: 'progress' },
    play: async ({ canvasElement }) => {
        await screen.findByRole('heading', { name: 'Fortschritt der Einladung' });
        expect(canvasElement.querySelector('[data-tour-target="invite-row-progress"]')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Weiter zu „Beratende einladen“' })).not.toBeInTheDocument();
    },
};

export const OptionalFollowUp: Story = {
    args: { step: 'done' },
    play: async () => {
        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Weiter zu „Beratende einladen“' })).toBeVisible();
            expect(screen.getByRole('button', { name: 'Fertig' })).toBeVisible();
        });
    },
};

export const SelectFollowUp: Story = {
    args: { step: 'done' },
    play: async ({ args, userEvent }) => {
        await userEvent.click(await screen.findByRole('button', { name: 'Weiter zu „Beratende einladen“' }));
        await waitFor(() => {
            expect(args.onTerminalStatus).toHaveBeenCalledWith(
                expect.objectContaining({ tourId: tenantAdminsTour.id, status: 'completed' }),
                true,
            );
        });
    },
};
