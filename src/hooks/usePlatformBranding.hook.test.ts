import { describe, expect, it } from 'vite-plus/test';
import { pickPlatformTheming } from './usePlatformBranding.hook';
import type { TenantData } from '../types/tenant';

const tenantTheming = { primaryColor: '#a5000a' } as TenantData['theming'];

describe('platform branding source', () => {
    it('uses the platform branding when the TenantService answers', () => {
        const platform = { id: 0, theming: { primaryColor: '#2b5797' } } as unknown as TenantData;
        expect(pickPlatformTheming(platform, tenantTheming)?.primaryColor).toBe('#2b5797');
    });

    it('falls back to the existing tenant lookup when the endpoint is missing (404 -> null)', () => {
        expect(pickPlatformTheming(null, tenantTheming)?.primaryColor).toBe('#a5000a');
    });

    it('keeps a colourless platform colourless instead of borrowing a Träger colour', () => {
        const platform = { id: 0, theming: { logo: 'x' } } as unknown as TenantData;
        expect(pickPlatformTheming(platform, tenantTheming)?.primaryColor).toBeUndefined();
    });
});
