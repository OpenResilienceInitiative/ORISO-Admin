// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect } from 'storybook/test';

/** Story globals for the personal text size at 200 % on a 390px phone (ORISO-Admin#1742). */
export const PHONE_TEXT_200_GLOBALS = { viewport: { value: 'phone', isRotated: false }, textScale: '2' };

/** Guards the story itself: the 200 % setting really reached the root font size. */
export const expectRootTextAt200 = () => expect(getComputedStyle(document.documentElement).fontSize).toBe('32px');
