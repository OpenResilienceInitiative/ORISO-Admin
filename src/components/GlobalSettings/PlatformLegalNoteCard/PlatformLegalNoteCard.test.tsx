import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import i18n from '../../../i18n';
import { PlatformLegalNoteCard } from '.';

beforeEach(async () => {
    await i18n.changeLanguage('de');
});

const stored = { imprint: { de: 'Wir betreiben die Plattform.', en: 'We run the platform.' }, dataProtection: {} };

it('shows the stored note of the chosen language', async () => {
    render(<PlatformLegalNoteCard value={stored} onSave={vi.fn()} />);

    expect(screen.getByRole('textbox', { name: 'Plattform-Impressum' })).toHaveValue('Wir betreiben die Plattform.');

    await userEvent.click(screen.getByRole('radio', { name: /^EN –/ }));

    expect(screen.getByRole('textbox', { name: 'Plattform-Impressum' })).toHaveValue('We run the platform.');
});

it('saves every language, not only the one on screen', async () => {
    const onSave = vi.fn();
    render(<PlatformLegalNoteCard value={stored} onSave={onSave} />);

    await userEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Plattform-Datenschutzerklärung' }), 'Kurz erklärt.');
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].imprint).toMatchObject(stored.imprint);
    expect(onSave.mock.calls[0][0].dataProtection.de).toBe('Kurz erklärt.');
});

it.each([
    ['the admin is not a platform admin', { disabled: true }],
    ['the stored note could not be read', { loadFailed: true }],
])('offers no editing when %s', (_name, props) => {
    render(<PlatformLegalNoteCard onSave={vi.fn()} {...props} />);

    expect(screen.queryByRole('button', { name: 'Bearbeiten' })).toBeNull();
});
