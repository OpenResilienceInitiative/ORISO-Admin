import { describe, expect, it, vi } from 'vite-plus/test';
import addAgencyData from './addAgencyData';
import updateAgencyPostCodeRange from './updateAgencyPostCodeRange';

vi.mock('./updateAgencyPostCodeRange', () => ({ default: vi.fn() }));
vi.mock('../../utils/parseUserAuthInfo', () => ({ parseUserAuthInfo: () => ({ tenantId: 3 }) }));
vi.mock('../fetchData', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../fetchData')>()),
    fetchData: vi.fn(async () => ({ json: async () => ({ _embedded: { id: 7 } }) })),
}));

describe('addAgencyData: the centre exists but its postcode ranges were refused', () => {
    it('answers with the created centre and says so, instead of inviting a second create', async () => {
        vi.mocked(updateAgencyPostCodeRange).mockRejectedValueOnce(new Error('boom'));

        await expect(addAgencyData({ name: 'A', consultingType: 1 })).resolves.toEqual({
            id: 7,
            postCodeRangesFailed: true,
        });
    });
});
