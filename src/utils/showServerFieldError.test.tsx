import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import { snackbar } from '../components/Snackbar';
import { showServerFieldError } from './showServerFieldError';

const t = ((key: string) => key) as never;
/** A form that renders `username` and nothing else. */
const fakeForm = () => ({ getFieldsValue: vi.fn(() => ({ username: 'ada' })), setFields: vi.fn() });

describe('showServerFieldError', () => {
    it('marks and focuses the field', () => {
        const toast = vi.spyOn(snackbar, 'error').mockImplementation(vi.fn() as never);
        const form = fakeForm();
        render(<input id="user_username" aria-label="Username" />);

        expect(showServerFieldError(form, 'username', 'taken', t, { formName: 'user' })).toBe(true);

        expect(form.setFields).toHaveBeenCalledWith([{ name: 'username', errors: ['taken'] }]);
        expect(screen.getByLabelText('Username')).toHaveFocus();
        expect(toast).toHaveBeenCalledWith({ message: 'form.errors.notSaved', description: 'Username' });
    });

    it('says no for a field the form does not render', () => {
        const form = fakeForm();
        expect(showServerFieldError(form, 'password', 'refused', t)).toBe(false);
        expect(form.setFields).not.toHaveBeenCalled();
    });
});
