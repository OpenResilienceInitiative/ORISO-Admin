import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyToClipboard as LibCopyToClipboard } from 'react-copy-to-clipboard';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
// Verbatim backend mail renders (ORISO-UserService InviteFrameMailRenderer),
// the same fixtures the e-mail preview stories use. Never hand-edited.
import counsellorInviteHtml from '../../EmailPreview/fixtures/invite-long-content-de.html?raw';
import tenantInviteHtml from '../../EmailPreview/fixtures/invite-platform-de.html?raw';
import { EmailPreviewFrame } from '../../EmailPreview/EmailPreviewFrame';
import { M3Button } from '../../M3Button';
import { M3Checkbox } from '../../M3Checkbox';
import { Pill } from '../../Pill';
import type { TourPreviewId } from '../types';
import { FeatureAccessPractice } from './FeatureAccessPractice';
import { JourneyPractice } from './JourneyPractice';
import { SAMPLE_CONSENT, SAMPLE_IMPRINT, SAMPLE_PRIVACY, type SampleLanguage } from './sampleLegalTexts';
import { DpaSignaturePractice } from './DpaSignaturePractice';
import { LegalTemplateComparisonPractice } from './LegalTemplateComparisonPractice';
import { TenantAdminPractice } from './TenantAdminPractice';
import styles from './tourPreview.module.scss';

/**
 * Copies the sample text. The confirmation shows in the button itself: an app
 * snackbar would sit under the dialog's mask while a tour runs.
 */
const CopyTextButton = ({ text }: { text: string }) => {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) {
            return undefined;
        }
        const timer = window.setTimeout(() => setCopied(false), 2500);
        return () => window.clearTimeout(timer);
    }, [copied]);
    return (
        <div className={styles.copy}>
            <LibCopyToClipboard text={text} onCopy={(_copiedText, ok) => setCopied(ok)}>
                <M3Button variant="tonal" icon={copied ? <CheckIcon /> : <ContentCopyOutlinedIcon />}>
                    {t(copied ? 'productTour.preview.copiedShort' : 'productTour.preview.copy')}
                </M3Button>
            </LibCopyToClipboard>
            <span className={styles.visuallyHidden} aria-live="polite">
                {copied ? t('productTour.preview.copied') : ''}
            </span>
        </div>
    );
};

/** A sample text box. It scrolls, so it takes keyboard focus (axe: scrollable-region-focusable). */
const SampleText = ({ children, testId }: { children: string; testId?: string }) => {
    const { t } = useTranslation();
    const label = t('productTour.preview.sampleText');
    return (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        <div className={styles.legalText} role="region" aria-label={label} tabIndex={0} data-testid={testId}>
            {children}
        </div>
    );
};

const LanguagePills = ({
    value,
    onChange,
}: {
    value: SampleLanguage;
    onChange: (language: SampleLanguage) => void;
}) => {
    const { t } = useTranslation();
    return (
        <div className={styles.pills} role="group" aria-label={t('productTour.preview.language')}>
            {(['de', 'en'] as const).map((language) => (
                <Pill
                    key={language}
                    label={t(`productTour.preview.language.${language}`)}
                    selected={value === language}
                    onClick={() => onChange(language)}
                />
            ))}
        </div>
    );
};

const InviteMail = ({ kind }: { kind: 'tenant' | 'counsellor' }) => {
    const { t } = useTranslation();
    return (
        <div className={styles.stack}>
            <p className={styles.note}>{t(`productTour.preview.mail.${kind}.note`)}</p>
            <EmailPreviewFrame
                html={kind === 'counsellor' ? counsellorInviteHtml : tenantInviteHtml}
                title={t(
                    `productTour.preview.${kind === 'counsellor' ? 'counsellor' : 'tenant-admin'}-invite-mail.title`,
                )}
                height={460}
            />
        </div>
    );
};

const LegalSample = ({ doc }: { doc: 'imprint' | 'privacy' }) => {
    const { t } = useTranslation();
    const [language, setLanguage] = useState<SampleLanguage>('de');
    const text = (doc === 'imprint' ? SAMPLE_IMPRINT : SAMPLE_PRIVACY)[language];
    return (
        <div className={styles.stack}>
            <div className={styles.toolbar}>
                <LanguagePills value={language} onChange={setLanguage} />
                <CopyTextButton text={text} />
            </div>
            <SampleText testId="tour-preview-legal-text">{text}</SampleText>
            {doc === 'privacy' && (
                <div className={styles.consent}>
                    <span className={styles.label}>{t('productTour.preview.consent')}</span>
                    <p>{SAMPLE_CONSENT[language]}</p>
                </div>
            )}
        </div>
    );
};

type VersionStatus = 'published' | 'archived';
interface SampleVersion {
    version: number;
    status: VersionStatus;
    date: string;
}

/** Edit → save as draft → publish as a new version; all in memory. */
const LegalVersions = () => {
    const { t } = useTranslation();
    const fieldId = useId();
    const [draft, setDraft] = useState(SAMPLE_IMPRINT.de.split('\n').slice(0, 5).join('\n'));
    const [stage, setStage] = useState<'editing' | 'saved' | 'published'>('editing');
    const [versions, setVersions] = useState<SampleVersion[]>([
        { version: 1, status: 'published', date: '03.11.2026' },
    ]);

    const publish = () => {
        setVersions((current) => [
            { version: current.length + 1, status: 'published', date: t('productTour.preview.versions.today') },
            ...current.map((entry) => ({ ...entry, status: 'archived' as const })),
        ]);
        setStage('published');
    };

    return (
        <div className={styles.stack}>
            <label htmlFor={fieldId} className={styles.label}>
                {t('productTour.preview.versions.draft')}
            </label>
            <textarea
                id={fieldId}
                className={styles.textarea}
                rows={5}
                value={draft}
                onChange={(event) => {
                    setDraft(event.target.value);
                    setStage('editing');
                }}
            />
            <div className={styles.toolbar}>
                <span className={styles.status} aria-live="polite">
                    {t(`productTour.preview.versions.stage.${stage}`)}
                </span>
                <div className={styles.actions}>
                    <M3Button variant="outlined" onClick={() => setStage('saved')} disabled={stage !== 'editing'}>
                        {t('productTour.preview.versions.save')}
                    </M3Button>
                    <M3Button variant="filled" onClick={publish} disabled={stage !== 'saved'}>
                        {t('productTour.preview.versions.publish')}
                    </M3Button>
                </div>
            </div>
            <span className={styles.label}>{t('productTour.preview.versions.history')}</span>
            <ol className={styles.versions}>
                {versions.map((entry) => (
                    <li key={entry.version} className={styles.version}>
                        <strong>{t('productTour.preview.versions.version', { version: entry.version })}</strong>
                        <span>{entry.date}</span>
                        <span className={styles[entry.status]}>
                            {t(`productTour.preview.versions.status.${entry.status}`)}
                        </span>
                    </li>
                ))}
            </ol>
        </div>
    );
};

const LegalTranslation = () => {
    const { t } = useTranslation();
    const [language, setLanguage] = useState<SampleLanguage>('en');
    return (
        <div className={styles.stack}>
            <LanguagePills value={language} onChange={setLanguage} />
            <SampleText>{SAMPLE_IMPRINT[language].split('\n').slice(0, 8).join('\n')}</SampleText>
            <ul className={styles.choices}>
                <li>
                    <strong>{t('productTour.preview.translation.auto')}</strong>
                    {t('productTour.preview.translation.autoText')}
                </li>
                <li>
                    <strong>{t('productTour.preview.translation.manual')}</strong>
                    {t('productTour.preview.translation.manualText')}
                </li>
            </ul>
        </div>
    );
};

// Träger and centre only: the platform and department levels overwhelmed a first look (Frank, 2026-12-01).
const LEGAL_LEVELS = ['tenant', 'agency'] as const;
const FEATURE_LEVELS = ['platform', 'tenant', 'agency'] as const;

/** The inheritance ladder; legal texts fall back upwards, rules flow down. */
const Ladder = ({ kind }: { kind: 'legal' | 'feature' }) => {
    const { t } = useTranslation();
    const [rule, setRule] = useState<'default' | 'adjustable'>('adjustable');
    const levels = kind === 'legal' ? LEGAL_LEVELS : FEATURE_LEVELS;
    return (
        <div className={styles.stack}>
            <ol className={styles.ladder}>
                {levels.map((level) => (
                    <li key={level} className={styles.rung}>
                        <strong>{t(`productTour.preview.ladder.level.${level}`)}</strong>
                        <span>{t(`productTour.preview.ladder.${kind}.${level}`)}</span>
                    </li>
                ))}
            </ol>
            {kind === 'feature' && (
                <div className={styles.tryIt}>
                    <span className={styles.label}>{t('productTour.preview.ladder.try')}</span>
                    <div className={styles.pills} role="group" aria-label={t('productTour.preview.ladder.try')}>
                        <Pill
                            label={t('productTour.preview.ladder.rule.adjustable')}
                            selected={rule === 'adjustable'}
                            onClick={() => setRule('adjustable')}
                        />
                        <Pill
                            label={t('productTour.preview.ladder.rule.default')}
                            selected={rule === 'default'}
                            onClick={() => setRule('default')}
                        />
                    </div>
                    <p className={styles.result} aria-live="polite">
                        {rule === 'default' ? <LockOutlinedIcon aria-hidden /> : <TuneOutlinedIcon aria-hidden />}
                        {t(`productTour.preview.ladder.result.${rule}`)}
                    </p>
                </div>
            )}
        </div>
    );
};

// Same order as the go-live tour.
const GO_LIVE_STEPS = ['contract', 'agency', 'topics', 'counsellor', 'legal', 'active'] as const;

const AgencyGoLive = () => {
    const { t } = useTranslation();
    const [done, setDone] = useState<string[]>([]);
    const toggle = (key: string) =>
        setDone((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
    return (
        <div className={styles.stack}>
            <ol className={styles.checklist}>
                {GO_LIVE_STEPS.map((key) => {
                    const id = `tour-go-live-${key}`;
                    const label = t(`productTour.preview.goLive.${key}`);
                    return (
                        <li key={key}>
                            <M3Checkbox
                                id={id}
                                label={label}
                                checked={done.includes(key)}
                                onChange={() => toggle(key)}
                            />
                            <label htmlFor={id}>{label}</label>
                        </li>
                    );
                })}
            </ol>
            <p className={styles.status} aria-live="polite">
                {done.length === GO_LIVE_STEPS.length
                    ? t('productTour.preview.goLive.ready')
                    : t('productTour.preview.goLive.progress', { done: done.length, total: GO_LIVE_STEPS.length })}
            </p>
        </div>
    );
};

const SAMPLE_AGENCIES = ['north', 'centre', 'south'] as const;

/** The send dialog of a legal text: all centres, or only the ones you tick. */
const SendAudience = () => {
    const { t } = useTranslation();
    const [audience, setAudience] = useState<'all' | 'selected'>('all');
    const [picked, setPicked] = useState<string[]>([SAMPLE_AGENCIES[0]]);
    const toggle = (key: string) =>
        setPicked((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
    const count = audience === 'all' ? SAMPLE_AGENCIES.length : picked.length;
    return (
        <div className={styles.stack}>
            <div className={styles.pills} role="group" aria-label={t('productTour.preview.audience.label')}>
                <Pill
                    label={t('productTour.preview.audience.all')}
                    selected={audience === 'all'}
                    onClick={() => setAudience('all')}
                />
                <Pill
                    label={t('productTour.preview.audience.selected')}
                    selected={audience === 'selected'}
                    onClick={() => setAudience('selected')}
                />
            </div>
            {audience === 'selected' && (
                <ol className={styles.checklist}>
                    {SAMPLE_AGENCIES.map((key) => {
                        const id = `tour-audience-${key}`;
                        const label = t(`productTour.preview.audience.agency.${key}`);
                        return (
                            <li key={key}>
                                <M3Checkbox
                                    id={id}
                                    label={label}
                                    checked={picked.includes(key)}
                                    onChange={() => toggle(key)}
                                />
                                <label htmlFor={id}>{label}</label>
                            </li>
                        );
                    })}
                </ol>
            )}
            <p className={styles.status} aria-live="polite">
                {t('productTour.preview.audience.result', { count })}
            </p>
        </div>
    );
};

/** The delete confirmation with an invented account; nothing is deleted. */
const AccountDelete = () => {
    const { t } = useTranslation();
    const [stage, setStage] = useState<'ask' | 'pending' | 'restored'>('ask');
    return (
        <div className={styles.stack}>
            <div className={styles.consent}>
                <span className={styles.label}>{t('productTour.preview.delete.account')}</span>
                <p>Lisa Beispiel · lisa.beispiel@example.org</p>
            </div>
            <p className={styles.note}>{t(`productTour.preview.delete.stage.${stage}`)}</p>
            <div className={styles.actions}>
                {stage === 'ask' && (
                    <M3Button variant="filled" onClick={() => setStage('pending')}>
                        {t('productTour.preview.delete.confirm')}
                    </M3Button>
                )}
                {stage === 'pending' && (
                    <M3Button variant="outlined" onClick={() => setStage('restored')}>
                        {t('productTour.preview.delete.restore')}
                    </M3Button>
                )}
                {stage === 'restored' && (
                    <M3Button variant="text" onClick={() => setStage('ask')}>
                        {t('productTour.preview.delete.again')}
                    </M3Button>
                )}
            </div>
        </div>
    );
};

/** The body of one tour example. Mock data only; nothing is saved or sent. */
export const TourPreviewBody = ({ id, onSkip }: { id: TourPreviewId; onSkip?: () => void }) => {
    switch (id) {
        case 'tenant-admin-create-practice':
            return <TenantAdminPractice mode="create" onSkip={onSkip} />;
        case 'tenant-admin-invite-practice':
            return <TenantAdminPractice mode="invite" onSkip={onSkip} />;
        case 'tenant-admin-invite-mail':
            return <InviteMail kind="tenant" />;
        case 'counsellor-invite-mail':
            return <InviteMail kind="counsellor" />;
        case 'dpa-signature-practice':
            return <DpaSignaturePractice />;
        case 'legal-template-compare':
            return <LegalTemplateComparisonPractice />;
        case 'legal-imprint-sample':
            return <LegalSample doc="imprint" />;
        case 'legal-privacy-sample':
            return <LegalSample doc="privacy" />;
        case 'legal-versions':
            return <LegalVersions />;
        case 'legal-translation':
            return <LegalTranslation />;
        case 'legal-ladder':
            return <Ladder kind="legal" />;
        case 'feature-ladder':
            return <Ladder kind="feature" />;
        case 'journey-practice':
            return <JourneyPractice onSkip={onSkip} />;
        case 'feature-access-mail-practice':
            return <FeatureAccessPractice mode="mail" onSkip={onSkip} />;
        case 'feature-access-live-chat-practice':
            return <FeatureAccessPractice mode="live" onSkip={onSkip} />;
        case 'agency-go-live':
            return <AgencyGoLive />;
        case 'legal-send-audience':
            return <SendAudience />;
        case 'account-delete':
            return <AccountDelete />;
        default:
            return null;
    }
};
