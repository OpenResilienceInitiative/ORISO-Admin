import { describe, expect, it } from 'vite-plus/test';
import type { ConfigurationChangeEntry } from '../../../types/configurationLogs';
import type { LogT } from '../common/logRows';
import { configurationRow, durationText } from './configurationRows';

/** Echoes the key with its values, so the test sees which text and which values were chosen. */
const t: LogT = (key, options) => {
    const values: Record<string, unknown> = { ...(options ?? {}) };
    delete values.defaultValue;
    const shown = Object.entries(values)
        .map(([name, value]) => `${name}=${String(value)}`)
        .join(',');
    return shown ? `${key}(${shown})` : key;
};

const ENTRY: ConfigurationChangeEntry = {
    id: 4,
    changedAt: '2026-12-11T10:15:00Z',
    settingKey: 'deletion.chatType.MAIL.readWindow',
    settingGroup: 'DELETION',
    changedBy: { displayName: 'Abe Simpson', role: 'PLATFORM_ADMIN' },
    oldValue: 'P14D',
    newValue: 'P30D',
    appliesTo: 'NEW_ADVICE_SEEKERS',
    preset: null,
};

describe('durationText', () => {
    // DeletionSettingsService.format writes whole days as P{n}D (48 hours → P2D).
    it('reads whole days the way the UserService writes them', () => {
        expect(durationText('P30D', t)).toBe('logs.configuration.duration.days(count=30)');
        expect(durationText('P2D', t)).toBe('logs.configuration.duration.days(count=2)');
    });

    it('reads a duration that is not whole days in hours or minutes', () => {
        expect(durationText('PT36H', t)).toBe('logs.configuration.duration.hours(count=36)');
        expect(durationText('PT1M', t)).toBe('logs.configuration.duration.minutes(count=1)');
    });

    it('reads combined and calendar durations part by part', () => {
        expect(durationText('P1Y6M', t)).toBe(
            'logs.configuration.duration.join(first=logs.configuration.duration.years(count=1),second=logs.configuration.duration.months(count=6))',
        );
    });

    it('shows "–" for no value and the value itself when it is no duration', () => {
        expect(durationText(null, t)).toBe('logs.values.none');
        expect(durationText('P', t)).toBe('P');
        expect(durationText('true', t)).toBe('true');
    });
});

describe('configurationRow', () => {
    it('maps a change into the six columns: area, setting, who, applies to, old → new', () => {
        expect(configurationRow(ENTRY, t)).toMatchObject({
            id: '4',
            time: '2026-12-11T10:15:00Z',
            tenant: 'logs.configuration.group.DELETION',
            agency: 'logs.configuration.setting.deletion.chatType.MAIL.readWindow',
            actor: 'Abe Simpson',
            subject: 'logs.configuration.appliesTo.NEW_ADVICE_SEEKERS',
            badge: { label: 'logs.configuration.badge.single', tone: 'pending' },
            change: 'logs.change.fromTo(from=logs.configuration.duration.days(count=14),to=logs.configuration.duration.days(count=30))',
        });
    });

    it('shows the profile when one click on a preset caused the change', () => {
        const row = configurationRow({ ...ENTRY, preset: 'KDG_DEFAULTS' }, t);
        expect(row.badge).toMatchObject({ label: 'logs.configuration.preset.KDG_DEFAULTS', tone: 'active' });
    });

    it('labels an unknown setting, group or audience "Unbekannt (CODE)", never empty', () => {
        const row = configurationRow(
            { ...ENTRY, settingKey: 'sessionPolicy.asker', settingGroup: 'SESSION', appliesTo: 'EVERYONE' },
            t,
        );
        // The echoing `t` returns the key; the real i18next falls back to the defaultValue "Unbekannt (CODE)".
        expect(row.agency).toBe('logs.configuration.setting.sessionPolicy.asker');
        expect(row.tenant).toBe('logs.configuration.group.SESSION');
        expect(row.subject).toBe('logs.configuration.appliesTo.EVERYONE');
    });

    it('says "Unbekannt" for a missing name and "System" for a system change; never a login', () => {
        expect(configurationRow({ ...ENTRY, changedBy: { displayName: null, role: 'PLATFORM_ADMIN' } }, t).actor).toBe(
            'logs.values.unknown',
        );
        expect(configurationRow({ ...ENTRY, changedBy: null }, t).actor).toBe('logs.values.unknown');
        expect(configurationRow({ ...ENTRY, changedBy: { displayName: '  ', role: 'SYSTEM' } }, t).actor).toBe(
            'logs.values.system',
        );
    });

    it('marks a first value and missing group or audience', () => {
        const row = configurationRow({ ...ENTRY, oldValue: null, settingGroup: null, appliesTo: null }, t);
        expect(row.change).toBe('logs.configuration.change.first(value=logs.configuration.duration.days(count=30))');
        expect(row.tenant).toBe('logs.values.none');
        expect(row.subject).toBe('logs.values.none');
    });
});
