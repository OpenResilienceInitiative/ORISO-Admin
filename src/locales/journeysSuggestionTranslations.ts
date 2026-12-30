import { SUPPORTED_LANGUAGES } from '../utils/language';

/**
 * What the Reisen tiles say while the platform has stored no journeys (ORISO-Admin#1661), in all
 * supported Admin languages: the platform sees a suggestion, the levels below who has to act.
 */
const de = {
    title: 'Vorschlag – noch nicht gespeichert',
    text: 'Diese Reisen sind eine Vorlage. Träger und Beratungsstellen können erst eigene Schritte anpassen, wenn die Plattform die Reisen einmal gespeichert hat.',
    adopt: 'Als Plattform-Reisen übernehmen',
    'confirm.title': 'Vorschlag als Plattform-Reisen übernehmen?',
    'confirm.scope':
        'Das erste Speichern legt die Vorlage für alle Gesprächstypen und alle hier genannten Themen gleichzeitig an, nicht nur für eine einzelne Reise.',
    'confirm.topics': 'Themen: {{topics}}',
    platformFirst:
        'Ein Plattform-Admin muss die Reisen einmal speichern. Danach können Sie hier Ihre eigenen Schritte anpassen.',
};

type SuggestionCopy = Record<keyof typeof de, string>;
type Language = (typeof SUPPORTED_LANGUAGES)[number];

const copy: Record<Language, SuggestionCopy> = {
    de,
    'de@informal': {
        ...de,
        platformFirst:
            'Ein Plattform-Admin muss die Reisen einmal speichern. Danach kannst du hier deine eigenen Schritte anpassen.',
    },
    en: {
        title: 'Suggestion – not saved yet',
        text: 'These journeys are a template. Providers and counselling centres can only adapt their own steps once the platform has saved the journeys.',
        adopt: 'Use as platform journeys',
        'confirm.title': 'Use the suggestion as platform journeys?',
        'confirm.scope':
            'The first save stores the template for all conversation types and all topics listed here at once, not just for a single journey.',
        'confirm.topics': 'Topics: {{topics}}',
        platformFirst: 'A platform admin has to save the journeys once. After that you can adapt your own steps here.',
    },
    fr: {
        title: 'Proposition – pas encore enregistrée',
        text: 'Ces parcours sont un modèle. Les organismes et les centres de conseil ne pourront adapter leurs propres étapes qu’une fois les parcours enregistrés par la plateforme.',
        adopt: 'Reprendre comme parcours de la plateforme',
        'confirm.title': 'Reprendre la proposition comme parcours de la plateforme ?',
        'confirm.scope':
            'Le premier enregistrement crée le modèle pour tous les types de conversation et tous les thèmes indiqués ici en même temps, et pas seulement pour un seul parcours.',
        'confirm.topics': 'Thèmes : {{topics}}',
        platformFirst:
            'Un administrateur de la plateforme doit enregistrer les parcours une fois. Vous pourrez ensuite adapter vos propres étapes ici.',
    },
    ru: {
        title: 'Предложение – ещё не сохранено',
        text: 'Эти маршруты – шаблон. Организации и консультационные центры смогут изменять свои шаги только после того, как платформа один раз сохранит маршруты.',
        adopt: 'Принять как маршруты платформы',
        'confirm.title': 'Принять предложение как маршруты платформы?',
        'confirm.scope':
            'Первое сохранение создаёт шаблон сразу для всех типов бесед и всех указанных здесь тем, а не только для одного маршрута.',
        'confirm.topics': 'Темы: {{topics}}',
        platformFirst:
            'Администратор платформы должен один раз сохранить маршруты. После этого вы сможете изменить здесь свои шаги.',
    },
    tr: {
        title: 'Öneri – henüz kaydedilmedi',
        text: 'Bu yolculuklar bir şablondur. Kuruluşlar ve danışma merkezleri kendi adımlarını ancak platform yolculukları bir kez kaydettikten sonra uyarlayabilir.',
        adopt: 'Platform yolculukları olarak kullan',
        'confirm.title': 'Öneri, platform yolculukları olarak kullanılsın mı?',
        'confirm.scope':
            'İlk kayıt, şablonu yalnızca tek bir yolculuk için değil, tüm görüşme türleri ve burada belirtilen tüm konular için aynı anda oluşturur.',
        'confirm.topics': 'Konular: {{topics}}',
        platformFirst:
            'Bir platform yöneticisinin yolculukları bir kez kaydetmesi gerekir. Ardından kendi adımlarınızı burada uyarlayabilirsiniz.',
    },
    ti: {
        title: 'ሓሳብ – ገና ኣይተዓቀበን',
        text: 'እዞም ጉዕዞታት ኣብነት እዮም። ትካላትን ማእከላት ምኽርን ናይ ገዛእ ርእሶም ስጉምትታት ከመዓራርዩ ዝኽእሉ፣ እቲ መድረኽ ነቶም ጉዕዞታት ሓደ ግዜ ምስ ዓቀቦም ጥራይ እዩ።',
        adopt: 'ከም ጉዕዞታት መድረኽ ተጠቐም',
        'confirm.title': 'እቲ ሓሳብ ከም ጉዕዞታት መድረኽ ንጥቀመሉ ዶ?',
        'confirm.scope':
            'እቲ ናይ መጀመርታ ዕቀባ ነቲ ኣብነት ንኹሎም ዓይነታት ዝርርብን ኣብዚ ንዝተጠቕሱ ኩሎም ኣርእስትታትን ብሓንሳብ ይፈጥሮ፣ ንሓደ ጉዕዞ ጥራይ ኣይኮነን።',
        'confirm.topics': 'ኣርእስትታት፦ {{topics}}',
        platformFirst: 'ሓደ ኣመሓዳሪ መድረኽ ነቶም ጉዕዞታት ሓደ ግዜ ክዕቅቦም ኣለዎ። ድሕሪኡ ናይ ገዛእ ርእስኹም ስጉምትታት ኣብዚ ከተመዓራርዩ ትኽእሉ።',
    },
};

export const journeysSuggestionTranslations = (language: Language) => {
    const own = copy[language];
    return {
        'journeys.suggestion.title': own.title,
        'journeys.suggestion.text': own.text,
        'journeys.suggestion.adopt': own.adopt,
        'journeys.suggestion.confirm.title': own['confirm.title'],
        'journeys.suggestion.confirm.scope': own['confirm.scope'],
        'journeys.suggestion.confirm.topics': own['confirm.topics'],
        'journeys.tile.platformFirst': own.platformFirst,
    };
};
