import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { fetchData } from '../../../../api/fetchData';
import { dpiaTextGateway } from './dpiaTextGateway';

vi.mock('../../../../api/fetchData', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../../../api/fetchData')>()),
    fetchData: vi.fn(),
}));

const request = () => vi.mocked(fetchData).mock.calls[0][0];

afterEach(() => vi.clearAllMocks());

describe('dpiaTextGateway', () => {
    it('loads texts and status from GET /tenantadmin/dpia', async () => {
        vi.mocked(fetchData).mockResolvedValue({
            operator: {},
            sections: [
                { section: 'governance', text: '<p>a</p>', status: 'PUBLISHED' },
                { section: 'annexIndex', text: '<p>b</p>', status: 'DRAFT' },
            ],
        });

        await expect(dpiaTextGateway.load()).resolves.toEqual({
            texts: { governance: '<p>a</p>', annexIndex: '<p>b</p>' },
            statusBySection: { governance: 'PUBLISHED', annexIndex: 'DRAFT' },
        });
        expect(request().url).toMatch(/\/tenantadmin\/dpia$/);
        expect(request().method).toBe('GET');
    });

    it('fails to load from a service that does not know sections, so nothing can be saved over it', async () => {
        // An older TenantService ignores `sections` on PUT and replaces all master data with nothing.
        vi.mocked(fetchData).mockResolvedValue({ operator: { legalName: 'Kept' } });

        await expect(dpiaTextGateway.load()).rejects.toThrow();
    });

    it.each([
        [true, 'PUBLISHED'],
        [false, 'DRAFT'],
    ])('PUTs only the sections (publish=%s) and reads the stored result', async (publish, status) => {
        vi.mocked(fetchData).mockResolvedValue({
            sections: [{ section: 'governance', text: '<p>stored</p>', status }],
        });

        const result = await dpiaTextGateway.save({ governance: '<p>a</p>', annexIndex: '' }, publish);

        expect(request().method).toBe('PUT');
        expect(request().responseHandling).toContain('CONTENT');
        // No master data keys: the service leaves the operator record alone.
        expect(JSON.parse(request().bodyData as string)).toEqual({
            sections: [
                { section: 'governance', text: '<p>a</p>', status },
                { section: 'annexIndex', text: '', status },
            ],
        });
        expect(result.texts).toEqual({ governance: '<p>stored</p>' });
    });
});
