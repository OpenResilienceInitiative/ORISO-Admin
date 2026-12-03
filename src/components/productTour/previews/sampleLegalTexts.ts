/**
 * Mock legal texts for the tour examples. Invented organisation, invented
 * people; never shown to advice seekers and never saved. They exist so an
 * admin can see the shape of a good text and copy it as a starting point.
 */
export type SampleLanguage = 'de' | 'en';

export const SAMPLE_IMPRINT: Record<SampleLanguage, string> = {
    de: `Impressum

Musterträger e. V.
Beispielstraße 12
12345 Musterstadt

Vertreten durch den Vorstand: Erika Muster, Max Beispiel
Telefon: 0123 456789
E-Mail: kontakt@musterträger.example

Registergericht: Amtsgericht Musterstadt, VR 12345

Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV:
Erika Muster, Anschrift wie oben`,
    en: `Legal notice

Musterträger e. V.
Beispielstraße 12
12345 Musterstadt, Germany

Represented by the board: Erika Muster, Max Beispiel
Phone: +49 123 456789
Email: kontakt@musterträger.example

Register court: Amtsgericht Musterstadt, VR 12345

Responsible for content under § 18 (2) MStV:
Erika Muster, address as above`,
};

export const SAMPLE_PRIVACY: Record<SampleLanguage, string> = {
    de: `Datenschutzerklärung

1. Verantwortlich
Musterträger e. V., Beispielstraße 12, 12345 Musterstadt
E-Mail: datenschutz@musterträger.example

2. Datenschutzbeauftragte Person
Max Beispiel, dsb@musterträger.example

3. Welche Daten wir verarbeiten
Ihren Benutzernamen, Ihre Nachrichten und, wenn Sie es angeben, Ihre Postleitzahl. Wir brauchen sie, um Sie zu beraten (Art. 6 Abs. 1 lit. a DSGVO, Ihre Einwilligung).

4. Wie lange wir Daten speichern
Bis Sie Ihr Konto löschen, höchstens aber 12 Monate nach Ihrer letzten Nachricht.

5. Ihre Rechte
Sie können Auskunft, Berichtigung und Löschung verlangen und Ihre Einwilligung jederzeit widerrufen. Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren.`,
    en: `Privacy policy

1. Controller
Musterträger e. V., Beispielstraße 12, 12345 Musterstadt, Germany
Email: datenschutz@musterträger.example

2. Data protection officer
Max Beispiel, dsb@musterträger.example

3. What data we process
Your username, your messages and, if you give it, your postcode. We need them to counsel you (Art. 6(1)(a) GDPR, your consent).

4. How long we keep data
Until you delete your account, at most 12 months after your last message.

5. Your rights
You can ask for access, correction and deletion and withdraw your consent at any time. You can complain to a data protection authority.`,
};

/** The consent sentence as advice seekers read it (the editor keeps a link token in its place). */
export const SAMPLE_CONSENT: Record<SampleLanguage, string> = {
    de: 'Ich habe die Datenschutzerklärung gelesen und willige in die Verarbeitung meiner Daten zur Beratung ein.',
    en: 'I have read the privacy policy and consent to my data being processed for counselling.',
};
