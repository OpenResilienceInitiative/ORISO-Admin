import { afterEach, describe, expect, it } from 'vite-plus/test';
import { invalidFieldLabels } from './failedSubmitFeedback';
import { focusFirstInvalidField } from './formErrorNavigation';

afterEach(() => {
    document.body.innerHTML = '';
});

const twoCards = () => {
    document.body.innerHTML = `
        <form id="first"><label for="name_de">Name *</label><input id="name_de" /></form>
        <form id="second"><label for="internalIdentifier">Identifier *</label><input id="internalIdentifier" /></form>
    `;
    return document.getElementById('second')!;
};

describe('fields outside the form that reported them (two cards, one form instance)', () => {
    const errorFields = [
        { name: ['name', 'de'], errors: ['required'] },
        { name: ['internalIdentifier'], errors: ['required'] },
    ];

    it('names them as well', () => {
        expect(invalidFieldLabels(errorFields, { root: twoCards() })).toEqual(['Name', 'Identifier']);
    });

    it('focuses the first one', () => {
        expect(focusFirstInvalidField(errorFields, undefined, twoCards())).toBe(true);
        expect(document.activeElement?.id).toBe('name_de');
    });
});

describe('a group without a label element', () => {
    it('is named by what labels it, without the colon', () => {
        document.body.innerHTML = `
            <div id="postCodes" role="group" aria-labelledby="l"><p id="l">PLZ-Gebiete:</p><button>add</button></div>`;
        expect(invalidFieldLabels([{ name: ['postCodes'], errors: ['x'] }])).toEqual(['PLZ-Gebiete']);
        focusFirstInvalidField([{ name: ['postCodes'], errors: ['x'] }]);
        expect(document.activeElement?.textContent).toBe('add');
    });
});
