import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';
import { CaseHandoverConsentPolicyControl } from './CaseHandoverConsentPolicyControl';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

describe('CaseHandoverConsentPolicyControl', () => {
    it('offers four distinct outcomes without duplicating them for rule modes', async () => {
        render(
            <CaseHandoverConsentPolicyControl
                label="tenants.permissions.card.caseHandover.consentClient"
                policy={{ value: 'OPT_IN', mode: 'SUGGESTED' }}
                open
                onOpenChange={vi.fn()}
                onChange={vi.fn()}
            />,
        );

        // Names only: each consent option also carries a description (FE#1725).
        const expectedNames = ['OPT_IN', 'OPT_OUT', 'NONE', 'SILENT'].map(
            (value) => `tenants.permissions.consent.value.${value}`,
        );
        const buttons = within(screen.getByRole('list')).getAllByRole('button');
        expect(buttons).toHaveLength(expectedNames.length);
        buttons.forEach((button, index) => expect(button).toHaveAccessibleName(expectedNames[index]));
    });

    it('does not silently drop a requirement to offer a silent handover', () => {
        render(
            <CaseHandoverConsentPolicyControl
                label="Consent"
                policy={{ value: 'OPT_IN', mode: 'ENFORCED' }}
                open
                onOpenChange={vi.fn()}
                onChange={vi.fn()}
            />,
        );
        expect(within(screen.getByRole('list')).getAllByRole('button')).toHaveLength(2);
        expect(screen.queryByText('tenants.permissions.consent.value.SILENT')).toBeNull();
    });

    it.each([
        ['OPT_IN', 'switch-on'],
        ['OPT_OUT', 'switch-off'],
        ['NONE', 'inform'],
        ['SILENT', 'silent'],
    ] as const)('uses the supplied %s status glyph while the menu is closed', (value, icon) => {
        render(
            <CaseHandoverConsentPolicyControl
                label="Consent"
                policy={{ value, mode: 'SUGGESTED' }}
                open={false}
                onOpenChange={vi.fn()}
                onChange={vi.fn()}
            />,
        );

        expect(document.querySelector(`[data-icon="${icon}"]`)).toBeInTheDocument();
    });

    it('reports the selected consent value and mode', async () => {
        const onChange = vi.fn();
        render(
            <CaseHandoverConsentPolicyControl
                label="Consent"
                policy={{ value: 'NONE', mode: 'SUGGESTED' }}
                open
                onOpenChange={vi.fn()}
                onChange={onChange}
            />,
        );

        await userEvent.click(screen.getByRole('button', { name: 'tenants.permissions.consent.value.OPT_OUT' }));
        expect(onChange).toHaveBeenCalledWith({ value: 'OPT_OUT', mode: 'SUGGESTED' });
    });

    it('shows an inherited requirement as a disabled button with no menu and no information entry', async () => {
        const onChange = vi.fn();
        const onOpenChange = vi.fn();
        render(
            <CaseHandoverConsentPolicyControl
                label="Consent"
                policy={{ value: 'OPT_IN', mode: 'ENFORCED', inherited: true }}
                open={false}
                onOpenChange={onOpenChange}
                onChange={onChange}
            />,
        );

        const button = screen.getByRole('button', { name: 'Consent: tenants.permissions.consent.value.OPT_IN' });
        expect(button).toBeDisabled();
        expect(screen.getAllByRole('button')).toHaveLength(1);

        await userEvent.click(button);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(onChange).not.toHaveBeenCalled();
    });
});
