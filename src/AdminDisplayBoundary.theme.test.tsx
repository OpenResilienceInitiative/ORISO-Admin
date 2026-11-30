import { render, screen } from '@testing-library/react';
import { useTheme } from '@mui/material/styles';
import { describe, expect, it, vi } from 'vite-plus/test';

import { AdminDisplayBoundary } from './AdminApp';
import { buildAdminAntdTheme } from './theme/antdM3Theme';

vi.mock('./api/tenant/getPublicTenantData', () => ({ default: vi.fn().mockResolvedValue({}) }));
// Spy on the antd theme builder rather than read antd's token: no new antd import (#1171).
vi.mock('./theme/antdM3Theme', async (importOriginal) => {
    const original = await importOriginal<typeof import('./theme/antdM3Theme')>();
    return { ...original, buildAdminAntdTheme: vi.fn(original.buildAdminAntdTheme) };
});

const MuiProbe = () => <output aria-label="mui primary">{useTheme().palette.primary.main.toLowerCase()}</output>;

/**
 * ORISO-Admin#1685: a tenant brand reaches antd and MUI at standard contrast too. Before, antd got no seeds
 * at standard contrast and drew its icons and active states in the platform red #a5000a under a yellow brand.
 */
describe('AdminDisplayBoundary themes', () => {
    it('antd and MUI follow a yellow brand at standard contrast, never the platform red', () => {
        render(
            <AdminDisplayBoundary theming={{ primaryColor: '#f9a825' }} isReady>
                <MuiProbe />
            </AdminDisplayBoundary>,
        );
        const antdTheme = vi.mocked(buildAdminAntdTheme).mock.results.at(-1)?.value;
        expect(vi.mocked(buildAdminAntdTheme).mock.calls.at(-1)?.[0]).toMatchObject({ contrast: 'standard' });
        expect(antdTheme.token.colorPrimary.toLowerCase()).toBe('#f9a825');
        const muiPrimary = screen.getByLabelText('mui primary').textContent;
        expect(muiPrimary).not.toBe('#a5000a');
        expect(muiPrimary).not.toBe('#1976d2');
    });
});
