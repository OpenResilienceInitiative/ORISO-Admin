import { describe, expect, it } from 'vite-plus/test';
import {
    DELETION_SETTING_KEYS,
    STAFF_CIRCLES_KEY,
    type DeletionSetting,
    type StaffCircleRule,
} from '../../../types/DeletionSettings';
import {
    DELETION_PRESET_VALUES,
    configurationLogKey,
    detectProfile,
    firstOutOfRange,
    isAllowed,
    isoToPeriod,
    periodToIso,
    planSave,
    isEmptyPlan,
    presetTarget,
    sameDeletionValues,
    splitPeriod,
    toPeriod,
    valuesOf,
    type DeletionCardData,
} from './deletionSettingsModel';
import { deletionFixture } from './fixtures';

const DAY = 86_400;

describe('ISO-8601 durations (java.time.Duration shapes)', () => {
    it.each([
        ['P14D', 14 * DAY],
        ['PT48H', 2 * DAY],
        ['PT1M', 60],
        ['PT30S', 30],
        ['PT0S', 0],
        ['OFF', 'OFF'],
        ['P1DT2H3M4S', DAY + 2 * 3600 + 3 * 60 + 4],
    ])('reads %s', (iso, period) => {
        expect(isoToPeriod(iso)).toBe(period);
    });

    it.each(['P12M', 'P', 'PT', '', 'garbage', 'off'])('rejects %s', (iso) => {
        expect(isoToPeriod(iso)).toBeUndefined();
    });

    it.each([
        ['P7D', { amount: 7, unit: 'days' }],
        ['PT36H', { amount: 36, unit: 'hours' }],
        ['PT90M', { amount: 90, unit: 'minutes' }],
        ['PT90S', { amount: 90, unit: 'seconds' }],
        ['PT0S', { unit: 'immediately' }],
        ['OFF', { unit: 'off' }],
    ] as const)('shows and writes %s in the largest unit that divides it', (iso, parts) => {
        const period = isoToPeriod(iso)!;
        expect(splitPeriod(period)).toEqual(parts);
        expect(periodToIso(period)).toBe(iso);
        expect(toPeriod('amount' in parts ? parts.amount : 0, parts.unit)).toBe(period);
    });

    it('encodes every preset duration without months', () => {
        Object.values(DELETION_PRESET_VALUES).forEach((preset) =>
            DELETION_SETTING_KEYS.forEach((key) => expect(isoToPeriod(preset.deletion[key])).toBeGreaterThan(0)),
        );
    });
});

describe('preset detection', () => {
    it('recognises the GDPR defaults', () => {
        expect(detectProfile(valuesOf(deletionFixture('DSGVO_DEFAULTS')))).toBe('DSGVO_DEFAULTS');
    });

    it('recognises the KDG defaults', () => {
        expect(detectProfile(valuesOf(deletionFixture('KDG_DEFAULTS')))).toBe('KDG_DEFAULTS');
    });

    it('says custom as soon as one value differs', () => {
        const data = deletionFixture('KDG_DEFAULTS');
        data.accountInactivity = { ...data.accountInactivity!, otherMonths: 7 };
        expect(detectProfile(valuesOf(data))).toBe('CUSTOM');
    });

    it('says custom when a deletion duration differs', () => {
        const data = deletionFixture('DSGVO_DEFAULTS');
        data.deletion!.settings[0] = { ...data.deletion!.settings[0], value: 'P13D' };
        expect(detectProfile(valuesOf(data))).toBe('CUSTOM');
    });

    it('compares the durations the server normalises by value, not as text', () => {
        // The server sends whole days as P<n>D: 48 hours come back as P2D, 12 months as P365D.
        const data = deletionFixture('DSGVO_DEFAULTS');
        data.deletion!.settings = data.deletion!.settings.map((setting) =>
            setting.key === 'deletion.chatType.LIVE_CHAT.retention' ? { ...setting, value: 'P2D' } : setting,
        );
        expect(detectProfile(valuesOf(data))).toBe('DSGVO_DEFAULTS');
    });

    it('treats the same duration in another unit as equal', () => {
        const data = deletionFixture('DSGVO_DEFAULTS');
        data.deletion!.settings = data.deletion!.settings.map((setting: DeletionSetting) =>
            setting.key === 'deletion.chatType.LIVE_CHAT.retention' ? { ...setting, value: 'P2D' } : setting,
        );
        expect(detectProfile(valuesOf(data))).toBe('DSGVO_DEFAULTS');
    });

    it('ignores the "stay signed in" maximum while the option is off', () => {
        const data = deletionFixture('KDG_DEFAULTS');
        data.sessionPolicy = {
            ...data.sessionPolicy!,
            consultant: { ...data.sessionPolicy!.consultant, staySignedInMaxDays: 3 },
        };
        expect(detectProfile(valuesOf(data))).toBe('KDG_DEFAULTS');
    });

    it('leaves out stores that did not load and the admins row the payload lacks', () => {
        const data: DeletionCardData = { deletion: deletionFixture('KDG_DEFAULTS').deletion };
        expect(detectProfile(valuesOf(data))).toBe('KDG_DEFAULTS');
        const noAdmins = deletionFixture('DSGVO_DEFAULTS');
        delete noAdmins.sessionPolicy!.admin;
        expect(detectProfile(valuesOf(noAdmins))).toBe('DSGVO_DEFAULTS');
    });

    it('has no profile while nothing loaded', () => {
        expect(detectProfile(valuesOf({}))).toBeUndefined();
    });
});

describe('save plan', () => {
    it('sends only the stores that change, with their revision', () => {
        const base = deletionFixture('DSGVO_DEFAULTS');
        const target = valuesOf(base);
        target.accountInactivity = { ...target.accountInactivity!, askerMonths: 9 };
        const plan = planSave(base, target, null);
        expect(plan.accountInactivity).toEqual({ ...base.accountInactivity, askerMonths: 9 });
        expect(plan.temporaryAccounts).toBeUndefined();
        expect(plan.sessionPolicy).toBeUndefined();
        expect(plan.deletion).toBeUndefined();
    });

    it('keeps the deletion values the plan was made from, to compare before writing', () => {
        const base = deletionFixture('DSGVO_DEFAULTS');
        const target = valuesOf(base);
        target.deletion = { ...target.deletion, 'deletion.chatType.MAIL.readWindow': 7 * DAY };
        expect(planSave(base, target, null).deletionBase).toBe(base.deletion);
        expect(planSave(base, valuesOf(base), null).deletionBase).toBeUndefined();
    });

    it('sends with each change the value the card showed, so the UserService refuses a stale save', () => {
        const base = deletionFixture('DSGVO_DEFAULTS');
        const target = valuesOf(base);
        const shown = valuesOf(base).deletion['deletion.chatType.MAIL.readWindow'];
        target.deletion = { ...target.deletion, 'deletion.chatType.MAIL.readWindow': 7 * DAY };
        expect(planSave(base, target, null).deletion?.changes).toEqual([
            { key: 'deletion.chatType.MAIL.readWindow', value: 'P7D', expectedValue: periodToIso(shown) },
        ]);
    });

    it('sends changed durations as ISO-8601 without a preset', () => {
        const base = deletionFixture('DSGVO_DEFAULTS');
        const target = valuesOf(base);
        target.deletion = { ...target.deletion, 'deletion.chatType.MAIL.readWindow': 7 * DAY };
        expect(planSave(base, target, null).deletion).toEqual({
            changes: [{ key: 'deletion.chatType.MAIL.readWindow', value: 'P7D', expectedValue: 'P14D' }],
            preset: null,
        });
    });

    it('applies a preset to every loaded store and names it in the deletion request', () => {
        const base = deletionFixture('DSGVO_DEFAULTS');
        const plan = planSave(base, presetTarget(valuesOf(base), 'KDG_DEFAULTS'), 'KDG_DEFAULTS');
        expect(plan.accountInactivity).toMatchObject({ askerMonths: 6, consultantMonths: 6, otherMonths: 6 });
        expect(plan.temporaryAccounts).toMatchObject({
            callDeleteAfterMinutes: 5,
            callMaxLifetimeHours: 12,
            chatInactivityDays: 14,
            hidePasswordField: base.temporaryAccounts!.hidePasswordField,
        });
        expect(plan.sessionPolicy?.asker).toEqual({
            inactivityMinutes: 15,
            staySignedInEnabled: true,
            staySignedInMaxDays: 7,
        });
        // Off in the preset: the maximum keeps its stored value.
        expect(plan.sessionPolicy?.consultant).toEqual({
            inactivityMinutes: 15,
            staySignedInEnabled: false,
            staySignedInMaxDays: base.sessionPolicy!.consultant.staySignedInMaxDays,
        });
        expect(plan.deletion).toEqual({
            changes: [
                { key: 'deletion.chatType.MAIL.readWindow', value: 'P7D', expectedValue: 'P14D' },
                { key: 'deletion.chatType.MAIL.retention', value: 'P180D', expectedValue: 'P365D' },
                { key: 'deletion.chatType.LIVE_CHAT.retention', value: 'P1D', expectedValue: 'P2D' },
                { key: 'deletion.chatType.GROUP_CHAT.readWindow', value: 'P7D', expectedValue: 'P14D' },
                { key: 'deletion.chatType.GROUP_CHAT.retention', value: 'P14D', expectedValue: 'P30D' },
                { key: 'deletion.chatType.INTERNAL_GROUP_CHAT.retention', value: 'P30D', expectedValue: 'P90D' },
                { key: 'deletion.deletedAdviceSeekerNotice', value: 'P14D', expectedValue: 'P30D' },
            ],
            preset: 'KDG_DEFAULTS',
        });
    });

    it('sends no deletion request when a preset changes no deletion value', () => {
        // The UserService refuses an empty list of changes (400), which would stop the other stores' saves.
        const base = deletionFixture('KDG_DEFAULTS');
        base.accountInactivity = { ...base.accountInactivity!, otherMonths: 7 };
        const plan = planSave(base, presetTarget(valuesOf(base), 'KDG_DEFAULTS'), 'KDG_DEFAULTS');
        expect(plan.deletion).toBeUndefined();
        expect(plan.accountInactivity?.otherMonths).toBe(6);
    });

    it('plans nothing when a preset is already in place', () => {
        const base = deletionFixture('KDG_DEFAULTS');
        expect(isEmptyPlan(planSave(base, presetTarget(valuesOf(base), 'KDG_DEFAULTS'), 'KDG_DEFAULTS'))).toBe(true);
    });
});

describe('preset limits', () => {
    it('allows "off" only where the server says so, and "immediately" only from a minimum of zero', () => {
        const { settings } = deletionFixture('DSGVO_DEFAULTS').deletion!;
        const readWindow = settings.find((setting) => setting.key === 'deletion.chatType.MAIL.readWindow')!;
        const handover = settings.find((setting) => setting.key === 'deletion.caseHandover.retention')!;
        expect(isAllowed(readWindow, 'OFF')).toBe(false);
        expect(isAllowed(readWindow, 0)).toBe(true);
        expect(isAllowed({ ...readWindow, min: 'PT1M' }, 0)).toBe(false);
        expect(isAllowed(handover, 'OFF')).toBe(true);
        expect(isAllowed({ ...handover, offAllowed: undefined }, 'OFF')).toBe(false);
    });

    it('names the first value a preset would set outside the range the server sent', () => {
        const base = deletionFixture('DSGVO_DEFAULTS');
        base.deletion!.settings = base.deletion!.settings.map((setting) =>
            setting.key === 'deletion.chatType.GROUP_CHAT.readWindow' ? { ...setting, max: 'P6D' } : setting,
        );
        expect(firstOutOfRange(base, presetTarget(valuesOf(base), 'KDG_DEFAULTS'))?.key).toBe(
            'deletion.chatType.GROUP_CHAT.readWindow',
        );
        const open = deletionFixture('DSGVO_DEFAULTS');
        expect(firstOutOfRange(open, presetTarget(valuesOf(open), 'KDG_DEFAULTS'))).toBeUndefined();
    });
});

describe('configuration log keys', () => {
    it('uses the deletion key itself', () => {
        expect(configurationLogKey.deletion('deletion.chatType.MAIL.readWindow')).toBe(
            'deletion.chatType.MAIL.readWindow',
        );
    });
});

describe('the circles of a deleted counsellor (ORISO-Frontend#2974)', () => {
    const withRule = (value: string): DeletionCardData => {
        const data = deletionFixture('KDG_DEFAULTS');
        return {
            ...data,
            deletion: {
                settings: data.deletion!.settings.map((setting) =>
                    setting.key === STAFF_CIRCLES_KEY ? { ...setting, value: value as StaffCircleRule } : setting,
                ),
            },
        };
    };

    it('belongs to no profile, and no preset changes it', () => {
        const data = withRule('ALWAYS_DELETE');
        expect(detectProfile(valuesOf(data))).toBe('KDG_DEFAULTS');
        const plan = planSave(data, presetTarget(valuesOf(data), 'DSGVO_DEFAULTS'), 'DSGVO_DEFAULTS');
        expect(plan.deletion?.changes.map((change) => change.key)).not.toContain(STAFF_CIRCLES_KEY);
    });

    it('counts as a change another admin made', () => {
        expect(sameDeletionValues(withRule('ALWAYS_DELETE').deletion!, withRule('ALWAYS_DELETE').deletion!)).toBe(true);
        expect(sameDeletionValues(withRule('ALWAYS_DELETE').deletion!, withRule('TAKEOVER_REQUIRED').deletion!)).toBe(
            false,
        );
    });

    it('sends nothing for a rule this Admin does not know', () => {
        const data = withRule('SOMETHING_NEW');
        expect(valuesOf(data).staffCircles).toBeUndefined();
        expect(planSave(data, { ...valuesOf(data), staffCircles: 'ALWAYS_DELETE' }, null).deletion).toBeUndefined();
    });
});
