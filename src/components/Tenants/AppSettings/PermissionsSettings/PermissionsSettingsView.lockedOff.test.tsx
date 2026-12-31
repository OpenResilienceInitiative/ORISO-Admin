import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';
import type { PolicyValue } from '../../../../types/permissionPolicy';
import { isHiddenByLockAbove } from './permissionsSettingsUtils';
import { PermissionsSettingsView } from './PermissionsSettingsView';

vi.mock('react-i18next', () => {
    const t = (key?: string) => key ?? '';
    return {
        useTranslation: () => Object.assign([t, { language: 'de' }, true], { t, i18n: { language: 'de' } }),
        Trans: ({ i18nKey }: { i18nKey?: string }) => i18nKey ?? null,
        initReactI18next: { type: '3rdParty', init: () => undefined },
    };
});
vi.mock('./CaseHandoverCard', () => ({ CaseHandoverCard: () => null }));
vi.mock('../../../../resources/img/svg/permissions/one_on_one.svg', () => ({ ReactComponent: () => null }));
vi.mock('../../../../resources/img/svg/permissions/live_chat.svg', () => ({ ReactComponent: () => null }));
vi.mock('../../../../resources/img/svg/permissions/group.svg', () => ({ ReactComponent: () => null }));
vi.mock('../../../../resources/img/svg/permissions/group_internal.svg', () => ({ ReactComponent: () => null }));

const lockedOff: PolicyValue<boolean> = { value: false, mode: 'ENFORCED', inherited: true };
const lockedOn: PolicyValue<boolean> = { value: true, mode: 'ENFORCED', inherited: true };
const suggestedOff: PolicyValue<boolean> = { value: false, mode: 'SUGGESTED', inherited: true };
const ownLock: PolicyValue<boolean> = { value: false, mode: 'ENFORCED', inherited: false };

const UPLOAD = 'featureMediaUploadOneOnOneChatsEnabled';
const feature = (field: string) => document.querySelector(`[data-feature-policy="${field}"]`);

const renderMail = (level: 'platform' | 'tenant' | 'agency', policies: Record<string, PolicyValue<boolean>>) =>
    render(
        <PermissionsSettingsView
            tenantId="t1"
            excludeCardKeys={['liveChat', 'group', 'groupInternal']}
            isLoading={false}
            initialValues={{ settings: { featureCallsEnabled: true, featureSupervisionEnabled: true } }}
            formStateKey="k1"
            restrictedFields={new Set()}
            onToggleUpdate={vi.fn()}
            policyLevel={level}
            permissionPolicies={policies}
        />,
    );

describe('isHiddenByLockAbove (ORISO-Frontend#3119)', () => {
    it('hides only what a level above switched off and locked, and never on the platform page', () => {
        expect(isHiddenByLockAbove('tenant', lockedOff)).toBe(true);
        expect(isHiddenByLockAbove('agency', lockedOff)).toBe(true);
        expect(isHiddenByLockAbove('platform', lockedOff)).toBe(false);
        expect(isHiddenByLockAbove('agency', lockedOn)).toBe(false);
        expect(isHiddenByLockAbove('agency', suggestedOff)).toBe(false);
        expect(isHiddenByLockAbove('tenant', ownLock)).toBe(false);
    });
});

describe('features locked off from above (ORISO-Frontend#3119)', () => {
    it.each(['tenant', 'agency'] as const)('are not listed on the %s page', (level) => {
        renderMail(level, { [UPLOAD]: lockedOff });

        expect(feature(UPLOAD)).not.toBeInTheDocument();
    });

    it.each([
        ['a recommendation', suggestedOff],
        ['a lock that keeps the feature on', lockedOn],
        ["the level's own lock", ownLock],
    ])('keeps %s listed', (_name, policy) => {
        renderMail('tenant', { [UPLOAD]: policy });

        expect(feature(UPLOAD)).toBeInTheDocument();
    });

    it('stay listed on the platform page, where the lock is set', () => {
        renderMail('platform', { [UPLOAD]: lockedOff });

        expect(feature(UPLOAD)).toBeInTheDocument();
    });

    it('are left out of the side-chat dialog too', async () => {
        renderMail('agency', {
            featureSupervisionEnabled: lockedOn,
            featureVideoCallsSupervisionChatsEnabled: lockedOff,
            featureAudioCallsSupervisionChatsEnabled: suggestedOff,
        });

        await userEvent.click(screen.getByRole('button', { name: /tenants\.permissions\.supervision\.configure/ }));

        expect(feature('featureAudioCallsSupervisionChatsEnabled')).toBeInTheDocument();
        expect(feature('featureVideoCallsSupervisionChatsEnabled')).not.toBeInTheDocument();
    });
});
