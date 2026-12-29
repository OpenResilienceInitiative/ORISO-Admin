import { describe, expect, it } from 'vite-plus/test';
import {
    DEFAULT_PERMISSION_SETTINGS,
    resolvePermissionPolicy,
    applyEnforcedOnFields,
    applyForcedOffFields,
    applyPermissionConstraintsToSettings,
    applyVisibleTogglesAsValues,
    buildTenantAdminControlsPayload,
    enforcedFieldsToToggles,
    getEnforcedOnFields,
    getForcedOffFields,
    getRestrictedFields,
    platformPresetValues,
    isSubToggleDisabled,
    syncMasterTogglesToTenantAdminControls,
} from './permissionsSettingsUtils';

describe('permissions settings utils', () => {
    it.each([null, undefined])('requires explicit multiple supervisor consent for %s', (value) => {
        const field = 'featureMultipleSupervisorsEnabled';
        expect(resolvePermissionPolicy(undefined, field, value, new Set()).value).toBe(false);
        expect(resolvePermissionPolicy(undefined, field, value, new Set([field])).value).toBe(false);
    });

    it('resolves all feature fields forced off by hidden platform toggles', () => {
        const forcedOffFields = getForcedOffFields({ anonymousChat: false } as any);

        expect(forcedOffFields.has('featureAnonymousChatEnabled')).toBe(true);
        expect(forcedOffFields.has('featureVideoCallsAnonymousChatsEnabled')).toBe(true);
    });

    it('expands the media family toggles into their concrete feature fields', () => {
        const uploadOff = getForcedOffFields({ mediaUpload: false } as any);
        expect(uploadOff.has('featureMediaUploadEnabled')).toBe(true);
        expect(uploadOff.has('featureMediaUploadAnonymousChatsEnabled')).toBe(true);
        expect(uploadOff.has('featureMediaUploadOneOnOneChatsEnabled')).toBe(true);
        expect(uploadOff.has('featureMediaUploadGroupChatsEnabled')).toBe(true);
        expect(uploadOff.has('featureMediaUploadSupervisionChatsEnabled')).toBe(true);
        // family toggles stay independent of each other
        expect(uploadOff.has('featureMediaInlineDisplayEnabled')).toBe(false);

        const singleAiScan = getForcedOffFields({ mediaAiScanGroupChats: false } as any);
        expect(singleAiScan.has('featureMediaAiScanGroupChatsEnabled')).toBe(true);
        expect(singleAiScan.size).toBe(1);
    });

    it('lets an explicitly enabled AI scan child override the disabled hidden family master', () => {
        const forcedOffFields = getForcedOffFields({
            mediaAiScan: false,
            mediaAiScanOneOnOneChats: true,
            mediaAiScanGroupChats: false,
        } as any);

        expect(forcedOffFields.has('featureMediaAiScanEnabled')).toBe(true);
        expect(forcedOffFields.has('featureMediaAiScanOneOnOneChatsEnabled')).toBe(false);
        expect(forcedOffFields.has('featureMediaAiScanGroupChatsEnabled')).toBe(true);
    });

    it('defaults media upload and inline display on, AI scan off', () => {
        expect(DEFAULT_PERMISSION_SETTINGS.featureMediaUploadEnabled).toBe(true);
        expect(DEFAULT_PERMISSION_SETTINGS.featureMediaInlineDisplayEnabled).toBe(true);
        expect(DEFAULT_PERMISSION_SETTINGS.featureMediaAiScanEnabled).toBe(false);
        expect(DEFAULT_PERMISSION_SETTINGS.featureMediaAiScanOneOnOneChatsEnabled).toBe(false);
    });

    it('round-trips media enforcement fields into toggle keys', () => {
        const toggles = enforcedFieldsToToggles(
            new Set(['featureMediaInlineDisplayOneOnOneChatsEnabled', 'featureMediaUploadEnabled']),
        );

        expect(toggles).toEqual({ mediaInlineDisplayOneOnOneChats: true, mediaUpload: true });
    });

    it('resolves all feature fields enforced-on by upper-level enforcement flags', () => {
        const enforcedOnFields = getEnforcedOnFields({ videoCalls: true } as never);

        expect(enforcedOnFields.has('featureVideoCallsEnabled')).toBe(true);
        expect(enforcedOnFields.has('featureVideoCallsAnonymousChatsEnabled')).toBe(true);
        // Only enforced keys count; an unset key must not leak fields.
        expect(enforcedOnFields.has('featureAudioCallsEnabled')).toBe(false);
    });

    it('ignores enforcement flags that are not truthy', () => {
        expect(getEnforcedOnFields({ videoCalls: false } as never).size).toBe(0);
        expect(getEnforcedOnFields(undefined).size).toBe(0);
    });

    it('applies enforced-on fields as true without mutating the original settings object', () => {
        const original = { featureVideoCallsEnabled: false };
        const result = applyEnforcedOnFields(original, new Set(['featureVideoCallsEnabled']));

        expect(result).toEqual({ featureVideoCallsEnabled: true });
        expect(original).toEqual({ featureVideoCallsEnabled: false });
    });

    it('applies forced-off fields without mutating the original settings object', () => {
        const original = { featureAnonymousChatEnabled: true };
        const result = applyForcedOffFields(original, new Set(['featureAnonymousChatEnabled']));

        expect(result).toEqual({ featureAnonymousChatEnabled: false });
        expect(original).toEqual({ featureAnonymousChatEnabled: true });
    });

    it('maps visible platform toggles into concrete feature values', () => {
        const settings = applyVisibleTogglesAsValues({ calls: false, groupChat: true } as any);

        expect(settings.featureCallsEnabled).toBe(false);
        expect(settings.featureGroupChatV2Enabled).toBe(true);
    });

    it('maps each feature setting to its own toggle without gating sub-features by the card master', () => {
        // Anonymous master off, but the admin explicitly left video-in-anonymous ON. The stored
        // toggle must reflect that exact choice — NOT be rewritten to false by the master (that was
        // the "toggle springt zurück" bug). The master's own key still reflects the master.
        const result = syncMasterTogglesToTenantAdminControls({
            settings: {
                featureAnonymousChatEnabled: false,
                featureCallsEnabled: true,
                featureGroupChatV2Enabled: true,
                featureSupervisionEnabled: true,
                featureVideoCallsAnonymousChatsEnabled: true,
            },
        });

        expect(result.settings?.tenantAdminControls).toMatchObject({
            allowedPermissionToggles: {
                anonymousChat: false,
                calls: true,
                videoCallsAnonymousChats: true,
            },
        });
    });

    it('round-trips platform toggles losslessly even when a card master is off (no revert)', () => {
        // Platform disallows the 1:1 modality (calls master off) but keeps audio/video 1:1 allowed.
        // decode -> encode must return exactly what went in — this is the regression guard for the
        // "toggle springt zurück" bug.
        const allowed = {
            calls: false,
            audioCallsOneOnOneChats: true,
            videoCallsOneOnOneChats: true,
            supervisionOneOnOneChats: true,
            anonymousChat: true,
            audioCallsAnonymousChats: true,
        } as never;

        const settings = applyVisibleTogglesAsValues(allowed);
        const encoded = syncMasterTogglesToTenantAdminControls({ settings }).settings?.tenantAdminControls as {
            allowedPermissionToggles: Record<string, boolean>;
        };

        expect(encoded.allowedPermissionToggles.calls).toBe(false);
        expect(encoded.allowedPermissionToggles.audioCallsOneOnOneChats).toBe(true);
        expect(encoded.allowedPermissionToggles.videoCallsOneOnOneChats).toBe(true);
        expect(encoded.allowedPermissionToggles.supervisionOneOnOneChats).toBe(true);
    });

    it('restricts (disables) both forced-off and enforced-on fields for a lower role', () => {
        const restricted = getRestrictedFields({ videoCalls: false } as never, { audioCalls: true } as never);

        // forced-off video is locked (off), enforced-on audio is locked (on) — both non-editable.
        expect(restricted.has('featureVideoCallsEnabled')).toBe(true);
        expect(restricted.has('featureAudioCallsEnabled')).toBe(true);
        // a feature neither forced-off nor enforced-on stays editable.
        expect(restricted.has('featureThreadsEnabled')).toBe(false);
    });

    it('applies constraints: forced-off fields become false, enforced-on fields become true', () => {
        const result = applyPermissionConstraintsToSettings(
            { featureVideoCallsEnabled: true, featureAudioCallsEnabled: false },
            { videoCalls: false } as never,
            { audioCalls: true } as never,
        ) as Record<string, boolean>;

        expect(result.featureVideoCallsEnabled).toBe(false);
        expect(result.featureAudioCallsEnabled).toBe(true);
    });

    it('converts enforced field keys back into toggle-keyed enforcement flags', () => {
        const toggles = enforcedFieldsToToggles(
            new Set(['featureVideoCallsOneOnOneChatsEnabled', 'featureAudioCallsEnabled']),
        );

        expect(toggles.videoCallsOneOnOneChats).toBe(true);
        expect(toggles.audioCalls).toBe(true);
        expect(toggles.threads).toBeUndefined();
    });

    it('includes enforced toggles in the tenant admin controls payload', () => {
        const result = buildTenantAdminControlsPayload(
            { settings: { featureVideoCallsOneOnOneChatsEnabled: true } },
            undefined,
            true,
            { videoCallsOneOnOneChats: true } as never,
        );

        expect(result.enforcedPermissionToggles).toMatchObject({ videoCallsOneOnOneChats: true });
    });

    it('preserves existing toggles while building tenant admin controls payload', () => {
        const result = buildTenantAdminControlsPayload(
            { settings: { featureCallsEnabled: false } },
            { groupChat: true } as any,
            false,
        );

        expect(result).toMatchObject({
            permissionsPageEnabled: false,
            allowedPermissionToggles: {
                calls: false,
                groupChat: true,
            },
        });
    });

    it('disables sub toggles when their master toggle is off', () => {
        expect(
            isSubToggleDisabled(
                { key: 'group', masterField: ['settings', 'featureGroupChatV2Enabled'] } as any,
                [],
                false,
            ),
        ).toBe(true);
        expect(
            isSubToggleDisabled(
                { key: 'oneOnOne' } as any,
                ['settings', 'featureAudioCallsOneOnOneChatsEnabled'],
                false,
            ),
        ).toBe(true);
        expect(
            isSubToggleDisabled({ key: 'anonymous' } as any, ['settings', 'featureAnonymousChatEnabled'], false),
        ).toBe(false);
    });
});

// ORISO-Admin#1242 / TenantService#332: an omitted direct-invite field keeps the stored value, so a save
// must always carry an explicit boolean for all three.
describe('platformPresetValues direct invitations', () => {
    const keys = [
        'featureDirectInviteChatEnabled',
        'featureDirectInviteAudioEnabled',
        'featureDirectInviteVideoEnabled',
    ];

    it('seeds all three as explicit true', () => {
        const preset = platformPresetValues();
        keys.forEach((key) => expect(preset[key]).toBe(true));
    });

    it('takes the resolved policy value over the seed', () => {
        const preset = platformPresetValues({
            permissionPolicies: {
                featureDirectInviteVideoEnabled: { value: false, mode: 'ENFORCED', inherited: true },
            },
        });
        expect(preset.featureDirectInviteVideoEnabled).toBe(false);
        expect(preset.featureDirectInviteChatEnabled).toBe(true);
    });
});

// ORISO-UserService#1662: TenantService keeps a stored guest account mode when a save omits it, so a
// platform save carries all nine explicitly; default every mode allowed.
describe('platformPresetValues guest account modes', () => {
    it('seeds all nine as explicit true and takes a resolved policy over the seed', () => {
        const keys = ['Temporary', 'GuestChooses', 'Permanent'].flatMap((mode) =>
            ['Chat', 'Audio', 'Video'].map((medium) => `featureGuestAccount${mode}${medium}Enabled`),
        );
        keys.forEach((key) => expect(platformPresetValues()[key]).toBe(true));
        const preset = platformPresetValues({
            permissionPolicies: {
                featureGuestAccountPermanentChatEnabled: { value: false, mode: 'ENFORCED', inherited: true },
            },
        });
        expect(preset.featureGuestAccountPermanentChatEnabled).toBe(false);
        expect(preset.featureGuestAccountPermanentAudioEnabled).toBe(true);
    });

    // ORISO-Frontend#2491: the team chat on an enquiry is governed like supervision.
    describe('team chat on an enquiry (like supervision)', () => {
        const TEAM = [
            'featureVideoCallsTeamDiscussionsEnabled',
            'featureAudioCallsTeamDiscussionsEnabled',
            'featureVoiceMessagesTeamDiscussionsEnabled',
            'featureThreadsTeamDiscussionsEnabled',
            'featureMediaUploadTeamDiscussionsEnabled',
            'featureMediaInlineDisplayTeamDiscussionsEnabled',
        ];

        it('starts on with every feature on and the AI scan off, as supervision', () => {
            expect(DEFAULT_PERMISSION_SETTINGS.featureTeamDiscussionEnabled).toBe(true);
            TEAM.forEach((field) =>
                expect(DEFAULT_PERMISSION_SETTINGS[field as keyof typeof DEFAULT_PERMISSION_SETTINGS]).toBe(true),
            );
            expect(DEFAULT_PERMISSION_SETTINGS.featureMediaAiScanTeamDiscussionsEnabled).toBe(false);
        });

        it('a platform "off" of the team chat locks the master and its chat features, like supervision', () => {
            const off = getForcedOffFields({ teamDiscussion: false });
            expect(off.has('featureTeamDiscussionEnabled')).toBe(true);
            expect(off.has('featureVideoCallsTeamDiscussionsEnabled')).toBe(true);
            expect(off.has('featureThreadsTeamDiscussionsEnabled')).toBe(true);
            // The supervision family stays untouched.
            expect(off.has('featureSupervisionEnabled')).toBe(false);
        });

        it('the feature families include the team chat, as they include supervision chats', () => {
            expect(getForcedOffFields({ videoCalls: false }).has('featureVideoCallsTeamDiscussionsEnabled')).toBe(true);
            expect(getForcedOffFields({ mediaUpload: false }).has('featureMediaUploadTeamDiscussionsEnabled')).toBe(
                true,
            );
            const single = getForcedOffFields({ mediaAiScanTeamDiscussions: false });
            expect([...single]).toEqual(['featureMediaAiScanTeamDiscussionsEnabled']);
        });

        it('round-trips the team-chat toggles of the platform', () => {
            const settings = applyVisibleTogglesAsValues({ teamDiscussion: true, threadsTeamDiscussions: false });
            const encoded = syncMasterTogglesToTenantAdminControls({ settings }).settings?.tenantAdminControls as {
                allowedPermissionToggles: Record<string, boolean>;
            };
            expect(encoded.allowedPermissionToggles.teamDiscussion).toBe(true);
            expect(encoded.allowedPermissionToggles.threadsTeamDiscussions).toBe(false);
        });
    });
});
