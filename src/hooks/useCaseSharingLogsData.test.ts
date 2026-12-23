import { describe, expect, it } from 'vite-plus/test';
import { caseSharingChangesEndpoint } from '../appConfig';
import { toCaseSharingChanges } from './useCaseSharingLogsData';

describe('caseSharingChangesEndpoint', () => {
    it('targets the AgencyService agencyadmin endpoint', () => {
        expect(caseSharingChangesEndpoint).toMatch(/\/service\/agencyadmin\/agencies\/case-sharing-changes$/);
    });
});

describe('toCaseSharingChanges', () => {
    it('keeps entries and total from the backend', () => {
        const entry = {
            id: 1,
            agencyId: 5,
            agencyName: 'Beratungsstelle Mitte',
            tenantId: 1,
            changedAt: '2026-11-25T09:00:00Z',
            changedBy: null,
            previousModel: null,
            newModel: 'TEAM_COUNSELLING',
            source: 'AGENCY_SETTINGS',
        };
        expect(toCaseSharingChanges({ total: 7, entries: [entry] })).toEqual({ total: 7, entries: [entry] });
    });

    it('reads an empty or partial body as no changes', () => {
        expect(toCaseSharingChanges(undefined)).toEqual({ total: 0, entries: [] });
        expect(toCaseSharingChanges({})).toEqual({ total: 0, entries: [] });
    });
});
