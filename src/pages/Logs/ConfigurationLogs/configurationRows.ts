import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import type { ConfigurationChangeEntry } from '../../../types/configurationLogs';
import { shownName, type LogRow, type LogT } from '../common/logRows';

/**
 * The settings the configuration log knows today: the "Löschen" card (ADR-049 D7, ORISO-UserService#1941).
 * A key the Admin does not know yet (a link from a newer card) still filters and reads "Unbekannt (key)".
 */
export const CONFIGURATION_SETTING_KEYS = [
    'deletion.chatType.MAIL.readWindow',
    'deletion.chatType.MAIL.retention',
    'deletion.chatType.LIVE_CHAT.retention',
    'deletion.chatType.GROUP_CHAT.readWindow',
    'deletion.chatType.GROUP_CHAT.retention',
    'deletion.chatType.INTERNAL_GROUP_CHAT.retention',
    'deletion.deletedAdviceSeekerNotice',
] as const;

/**
 * The configuration log in the six common columns (ORISO-Admin#1368). The settings are global, so the place
 * columns carry what a setting is instead: Zeit · Bereich · Einstellung · Wer · Gilt für · Änderung.
 */

/** The text for a backend code; one the Admin has no text for yet stays visible: "Unbekannt (CODE)". */
const codeLabel = (key: string, code: string, t: LogT) =>
    t(key, { defaultValue: t('logs.values.unknownCode', { code }) });

const optionalCode = (prefix: string, code: string | null | undefined, t: LogT) =>
    code ? codeLabel(`${prefix}.${code}`, code, t) : t('logs.values.none');

// ISO-8601 durations. The UserService writes whole days as P{n}D (48 hours → P2D) and only a duration that is
// not whole days as PT{n}H or PT{n}M (DeletionSettingsService.format); Y, M, W and S are read too.
const ISO_DURATION = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;
const UNITS = ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds'] as const;

/** "30 Tage", "2 Tage", "36 Stunden"; a value that is no duration is shown as it is, a missing one as "–". */
export const durationText = (value: string | null | undefined, t: LogT): string => {
    if (value == null || value === '') return t('logs.values.none');
    const match = ISO_DURATION.exec(value);
    if (!match || value === 'P' || value.endsWith('T')) return value;
    const parts = UNITS.flatMap((unit, index) =>
        match[index + 1] == null ? [] : [t(`logs.configuration.duration.${unit}`, { count: Number(match[index + 1]) })],
    );
    return parts.reduce((first, second) => t('logs.configuration.duration.join', { first, second }));
};

export const configurationRow = (row: ConfigurationChangeEntry, t: LogT): LogRow => {
    const name = row.changedBy?.displayName?.trim();
    const system = row.changedBy?.role === 'SYSTEM' && !name;
    const value = durationText(row.newValue, t);
    return {
        id: String(row.id),
        time: row.changedAt ?? null,
        tenant: optionalCode('logs.configuration.group', row.settingGroup, t),
        agency: codeLabel(`logs.configuration.setting.${row.settingKey}`, row.settingKey, t),
        actor: system ? t('logs.values.system') : shownName(name, t),
        subject: optionalCode('logs.configuration.appliesTo', row.appliesTo, t),
        badge: row.preset
            ? {
                  tone: 'active',
                  Icon: TuneOutlinedIcon,
                  label: codeLabel(`logs.configuration.preset.${row.preset}`, row.preset, t),
              }
            : { tone: 'pending', Icon: TuneOutlinedIcon, label: t('logs.configuration.badge.single') },
        change:
            row.oldValue == null
                ? t('logs.configuration.change.first', { value })
                : t('logs.change.fromTo', { from: durationText(row.oldValue, t), to: value }),
    };
};
