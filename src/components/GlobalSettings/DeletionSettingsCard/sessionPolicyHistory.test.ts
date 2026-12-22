import { expect, it } from 'vite-plus/test';
import type { SessionPolicyChange } from '../../../types/SessionPolicySettings';
import { toSessionPolicyPeriods } from './sessionPolicyHistory';

const change = (overrides: Partial<SessionPolicyChange>): SessionPolicyChange => ({
    userType: 'asker',
    setting: 'inactivityMinutes',
    oldValue: null,
    newValue: '30',
    changedByName: null,
    effectiveFrom: '2026-11-21T09:00:00Z',
    ...overrides,
});

it('ends a value when the same setting of the same user type changes next, newest first', () => {
    const periods = toSessionPolicyPeriods([
        change({}),
        change({ oldValue: '30', newValue: '60', effectiveFrom: '2026-12-01T10:00:00Z' }),
        change({ oldValue: '60', newValue: '90', effectiveFrom: '2026-12-03T08:00:00Z' }),
    ]);
    expect(
        periods.map(({ newValue, effectiveFrom, effectiveUntil }) => [newValue, effectiveFrom, effectiveUntil]),
    ).toEqual([
        ['90', '2026-12-03T08:00:00Z', null],
        ['60', '2026-12-01T10:00:00Z', '2026-12-03T08:00:00Z'],
        ['30', '2026-11-21T09:00:00Z', '2026-12-01T10:00:00Z'],
    ]);
});

it('keeps another user type or another setting running when one changes', () => {
    const periods = toSessionPolicyPeriods([
        change({ userType: 'consultant' }),
        change({ setting: 'staySignedInMaxDays', newValue: '30' }),
        change({ oldValue: '30', newValue: '60', effectiveFrom: '2026-12-01T10:00:00Z' }),
        change({}),
    ]);
    const until = (userType: string, setting: string, value: string) =>
        periods.find((p) => p.userType === userType && p.setting === setting && p.newValue === value)?.effectiveUntil;
    expect(until('consultant', 'inactivityMinutes', '30')).toBeNull();
    expect(until('asker', 'staySignedInMaxDays', '30')).toBeNull();
    expect(until('asker', 'inactivityMinutes', '30')).toBe('2026-12-01T10:00:00Z');
    expect(until('asker', 'inactivityMinutes', '60')).toBeNull();
});

it('orders by time, not by the order the log arrives in', () => {
    const periods = toSessionPolicyPeriods([
        change({ oldValue: '30', newValue: '60', effectiveFrom: '2026-12-01T10:00:00Z' }),
        change({}),
    ]);
    expect(periods.map((p) => p.newValue)).toEqual(['60', '30']);
});
