import { useCallback, useEffect, useRef, useState } from 'react';
import type { i18n } from 'i18next';
import DOMPurify from 'dompurify';
import { normalizeLanguage, toIntlLocale } from '../../utils/language';

const fixedTranslation = (translator: i18n, key: string): string | undefined => {
    const value: unknown = translator.getResource?.(translator.language, 'translations', key);
    // Read literal resources from this language. i18next can otherwise fall back to another language
    // or interpolate values that do not belong in the fixed instructions.
    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- i18next's getResource returns an untyped leaf at this boundary.
    return typeof value === 'string' && value.trim() && !/\{\{|\$t\(/.test(value) ? value : undefined;
};

const plainText = (copy: string): string => {
    const fragment = DOMPurify.sanitize(copy, {
        ALLOWED_TAGS: ['br'],
        ALLOWED_ATTR: [],
        RETURN_DOM_FRAGMENT: true,
    });
    fragment.querySelectorAll('br').forEach((line) => line.replaceWith(' '));
    return (fragment.textContent ?? '').replace(/\s+/gu, ' ').trim();
};

const matchingLocalVoice = (voices: SpeechSynthesisVoice[], language: string) => {
    const matching = voices.filter((voice) => voice.localService && normalizeLanguage(voice.lang) === language);
    return matching.find((voice) => voice.default) ?? matching[0];
};

/** Optional spoken instructions for a single tour step. The browser voice stays on-device. */
export const useTourStepSpeech = (translator: i18n, index: number, titleKey: string, contentKey: string) => {
    const { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance } = globalThis;
    const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
    const [reading, setReading] = useState(false);
    const active = useRef<SpeechSynthesisUtterance | null>(null);

    const language = toIntlLocale(normalizeLanguage(translator.language));
    const voice = language && matchingLocalVoice(voices, language);
    const title = voice && fixedTranslation(translator, titleKey);
    const content = voice && fixedTranslation(translator, contentKey);

    useEffect(() => {
        if (!synthesis || !Utterance) return undefined;
        const refreshVoices = () => setVoices(synthesis.getVoices());
        synthesis.addEventListener('voiceschanged', refreshVoices);
        refreshVoices();
        return () => synthesis.removeEventListener('voiceschanged', refreshVoices);
    }, [synthesis, Utterance]);

    const stop = useCallback(() => {
        if (!active.current) return;
        active.current.onend = null;
        active.current.onerror = null;
        active.current = null;
        synthesis?.cancel();
        setReading(false);
    }, [synthesis]);

    useEffect(() => stop, [content, index, language, stop, title, voice]);

    const toggle = () => {
        if (active.current) {
            stop();
            return;
        }
        if (!synthesis || !Utterance || !voice || !title || !content) return;
        const heading = plainText(title);
        const body = plainText(content);
        if (!heading || !body) return;
        const separator = /[.!?…]$/u.test(heading) ? ' ' : '. ';
        const utterance = new Utterance(`${heading}${separator}${body}`);
        utterance.voice = voice;
        utterance.lang = voice.lang;
        const finish = () => {
            if (active.current !== utterance) return;
            active.current = null;
            setReading(false);
        };
        utterance.onend = finish;
        utterance.onerror = finish;
        active.current = utterance;
        setReading(true);
        try {
            synthesis.speak(utterance);
        } catch {
            finish();
        }
    };

    return { available: Boolean(synthesis && Utterance && title && content), reading, toggle, stop };
};
