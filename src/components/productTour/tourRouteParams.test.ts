import { describe, expect, it, vi } from 'vite-plus/test';
import { createTourRouteResolver, FIRST_AGENCY_PARAM } from './tourRouteParams';

vi.mock('../../api/agency/getAgencyData', () => ({ default: vi.fn() }));

describe('createTourRouteResolver', () => {
    it('returns plain routes unchanged without a lookup', async () => {
        const load = vi.fn();
        const resolve = createTourRouteResolver(load);
        await expect(resolve('/admin/home')).resolves.toBe('/admin/home');
        expect(load).not.toHaveBeenCalled();
    });

    it('fills in the first centre once per run', async () => {
        const load = vi.fn().mockResolvedValue('10');
        const resolve = createTourRouteResolver(load);
        await expect(resolve(`/admin/agency/${FIRST_AGENCY_PARAM}/general`)).resolves.toBe('/admin/agency/10/general');
        await expect(resolve(`/admin/agency/${FIRST_AGENCY_PARAM}/legal-settings`)).resolves.toBe(
            '/admin/agency/10/legal-settings',
        );
        expect(load).toHaveBeenCalledTimes(1);
    });

    it('resolves to undefined without a centre or when the lookup fails', async () => {
        await expect(
            createTourRouteResolver(async () => undefined)(`/admin/agency/${FIRST_AGENCY_PARAM}/general`),
        ).resolves.toBeUndefined();
        await expect(
            createTourRouteResolver(() => Promise.reject(new Error('offline')))(
                `/admin/agency/${FIRST_AGENCY_PARAM}/general`,
            ),
        ).resolves.toBeUndefined();
    });
});
