import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'postcss';
import { compileString } from 'sass';
import { describe, expect, it } from 'vite-plus/test';

const read = (relativePath: string) => readFileSync(resolve(__dirname, '..', relativePath), 'utf8');

const scrollbarsPartial = readFileSync(resolve(__dirname, './_scrollbars.scss'), 'utf8');

describe('quiet scrollbar mixin', () => {
    it('keeps native controls in forced colors and reveals the thumb only while scrolling', () => {
        expect(scrollbarsPartial).toContain('@media not (forced-colors: active)');
        expect(scrollbarsPartial).toContain('scrollbar-width: thin;');
        expect(scrollbarsPartial).toContain('--oriso-native-scroll-thumb: transparent;');
        expect(scrollbarsPartial).toMatch(/&\[data-oriso-scrolling\]\s*{\s*--oriso-native-scroll-thumb:/);
        expect(scrollbarsPartial).toContain('scrollbar-color: var(--oriso-native-scroll-thumb) transparent;');
    });

    it('uses the WebKit fallback only without standard color support', () => {
        const { css } = compileString(`${scrollbarsPartial}
.probe { @include quiet; }`);
        const guards: string[] = [];
        parse(css).walkRules('.probe::-webkit-scrollbar-thumb', (rule) => {
            const { parent } = rule;
            if (parent?.type === 'atrule') {
                guards.push(`@${parent.name} ${parent.params}`);
            }
        });
        expect(guards).toEqual(['@supports not (scrollbar-color: auto)']);
    });

    it('keeps the native drag target', () => {
        expect(scrollbarsPartial).not.toContain('scrollbar-width: none');
    });
    it('keeps comments out of every compiled consumer', () => {
        expect(scrollbarsPartial).not.toMatch(/^\s*\/\*/m);
    });
});

describe('the legal/contract reader — surface 1 of the owner report', () => {
    const editorStyles = read('components/FormPluginEditor/M3RichTextEditor.module.scss');

    it('treats the reading viewport once, for all three scrolling variants', () => {
        // `.editorContentScroll` becomes a scroller in three separate blocks
        // (the 800x740 deck card >=600px, the fullscreen dialog, and the
        // bounded fluid READ card). A single top-level rule covers all of
        // them; on the non-scrolling fluid WRITE variant it is inert.
        expect(editorStyles).toMatch(/\n\.editorContentScroll\s*{\s*@include scrollbars\.quiet;\s*\n}/);
    });

    it('keeps the reading viewport scrollable rather than hiding its scrollbar', () => {
        // A DPA runs to several screens. The chapter bar under the box
        // navigates BETWEEN chapters; it says nothing about how much of the
        // current chapter is left, so the thumb has to stay.
        expect(editorStyles).not.toMatch(/\.editorContentScroll\s*{[^}]*scrollbar-width:\s*none/);
    });
});

describe('the signup surfaces — surface 2 of the owner report ("even more visible")', () => {
    it('quiets the public page shell, the scroller the app gave back to the page', () => {
        const shells = read('styles/scrollSurfaces.scss');
        expect(shells).toMatch(/\.publicLayout[^{]*{\s*@include scrollbars\.quiet;/);
    });

    it('quiets the onboarding sheet body without giving up its stable gutter', () => {
        // The gutter is what stops the step content shifting sideways when a
        // step grows past the fold — it is a layout fix, not the defect. Only
        // the track had to go.
        const onboarding = read('pages/TenantOnboarding/styles.module.scss');
        expect(onboarding).toMatch(/\.sheetBody\s*{[\s\S]*scrollbar-gutter:\s*stable;/);
        expect(onboarding).toMatch(/\.sheetBody\s*{[\s\S]*@include scrollbars\.quiet;/);
    });

    it('quiets the DPA forward dialog body', () => {
        const forwardDialog = read('components/DpaForwardDialog/styles.module.scss');
        expect(forwardDialog).toMatch(/\.ant-modal-body\s*{[\s\S]*@include scrollbars\.quiet;/);
    });
});

describe('the DPA blocker — the reader surface inside the admin', () => {
    const blockerStyles = read('components/DpaBlocker/styles.module.scss');

    it('quiets the full-viewport overlay, which reads as the window scrollbar', () => {
        expect(blockerStyles).toMatch(/\.overlay\s*{[\s\S]*@include scrollbars\.quiet;/);
    });

    it('quiets the card body that scrolls the sign form', () => {
        expect(blockerStyles).toMatch(/\.cardBody\s*{[\s\S]*@include scrollbars\.quiet;/);
    });
});

describe('the horizontal control rows keep the full-hide pattern', () => {
    /*
     * Guard against an over-eager future sweep that "unifies" every scrollbar
     * onto the quiet mixin. These rows are hidden on purpose and each already
     * carries a REPLACEMENT affordance — the chapter row has a 32px edge fade
     * plus prev/next arrows (pinned by legalReader.styles.test.ts). Giving
     * them a visible thumb back would put a scrollbar under the chips the fade
     * exists to dissolve.
     */
    it('keeps the chapter-chip row hidden behind its edge fade', () => {
        const editorGlobals = read('components/FormPluginEditor/FormPluginEditor.styles.scss');
        const row = editorGlobals.match(/&-anchorNavRow\s*{[\s\S]*?\n {4}}/)?.[0] ?? '';
        expect(row).toMatch(/scrollbar-width:\s*none;/);
        expect(row).toMatch(/&::-webkit-scrollbar\s*{[\s\S]*display:\s*none;/);
    });
});
