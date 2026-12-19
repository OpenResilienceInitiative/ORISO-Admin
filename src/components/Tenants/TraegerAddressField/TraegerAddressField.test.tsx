import { renderToString } from 'react-dom/server';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';
import { CardEditable } from '../../CardEditable';
import { TraegerAddressField } from './index';
import de from '../../../locales/de/translation.json';
import en from '../../../locales/en/translation.json';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const HINT = 'tenants.form.address.missing';

// Hosted in CardEditable in edit mode, the form the Träger information card uses in production.
const renderField = (initialValues: Record<string, string> = {}) =>
    render(
        <CardEditable titleKey="card.title" onSave={vi.fn()} editMode initialValues={initialValues}>
            <TraegerAddressField />
        </CardEditable>,
    );

/**
 * Frank, 19 Dec (ORISO-Frontend#2926): a Träger without an address keeps the platform address in its
 * mail footer as a fallback, and the admin says "Adresse fehlt".
 */
describe('TraegerAddressField', () => {
    it('says the address is missing when none is stored', async () => {
        renderField();

        expect(await screen.findByText(HINT)).toBeInTheDocument();
    });

    it('treats a blank address as missing, as the mail footer does', async () => {
        renderField({ address: '   ' });

        expect(await screen.findByText(HINT)).toBeInTheDocument();
    });

    it('shows no hint when an address is stored', () => {
        renderField({ address: 'Nordstraße 5, 24103 Kiel' });

        expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    });

    // Review: useWatch is undefined on the first render, so the hint must not flash for a stored
    // address. renderToString runs no effects, so it shows exactly that first render.
    it('shows no hint on the very first render when an address is stored', () => {
        const html = renderToString(
            <CardEditable titleKey="card.title" onSave={vi.fn()} editMode initialValues={{ address: 'Weg 1' }}>
                <TraegerAddressField />
            </CardEditable>,
        );

        expect(html).toContain('Weg 1');
        expect(html).not.toContain(HINT);
    });

    it('drops the hint as soon as an address is typed', async () => {
        renderField();
        await screen.findByText(HINT);

        await userEvent.type(screen.getByLabelText('tenants.add.form.address.label'), 'Weg 1');

        expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    });

    // Review: the store fallback must degrade, not throw, where no form surrounds the field.
    it('renders without a surrounding form instead of throwing', () => {
        expect(() => render(<TraegerAddressField />)).not.toThrow();
    });

    it('has the hint in German and English', () => {
        expect((de as Record<string, string>)[HINT]).toMatch(/^Adresse fehlt\./);
        expect((en as Record<string, string>)[HINT]).toMatch(/^Address missing\./);
    });
});
