import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import MarkEmailReadOutlined from '@mui/icons-material/MarkEmailReadOutlined';
import { DpaLegalReader } from '../../DpaLegalForm/DpaLegalReader';
import { M3Button } from '../../M3Button';
import { M3Checkbox } from '../../M3Checkbox';
import styles from './tourPreview.module.scss';

const COPY = 'productTour.preview.dpa-signature-practice';
const SAMPLE_SIGNER_EMAIL = 'pat@example.test';

type Stage = 'mail' | 'agreement' | 'signed' | 'renewal';

/** Rehearses the versioned signing flow using local state. */
export const DpaSignaturePractice = () => {
    const { t, i18n } = useTranslation();
    const [stage, setStage] = useState<Stage>('mail');
    const [version, setVersion] = useState(1);
    const [expired, setExpired] = useState(false);
    const [accepted, setAccepted] = useState(false);
    const consentId = useId();
    const title = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        if (stage !== 'mail') title.current?.focus();
    }, [stage]);

    const versionLabel = t(`${COPY}.version`, { version });
    const agreement = `<p>${t(`${COPY}.agreement.body`)}</p><p>${t(
        `${COPY}.agreement.${version === 1 ? 'original' : 'updated'}`,
    )}</p>`;
    const openAgreement = () => {
        setAccepted(false);
        setStage('agreement');
    };

    return (
        <div className={styles.stack}>
            <h2 className={styles.note} tabIndex={-1} ref={title}>
                {t(`${COPY}.${stage}.title`, { version })}
            </h2>
            {stage === 'mail' && (
                <div className={styles.tryIt}>
                    <strong>{t(`${COPY}.mail.recipient`, { email: SAMPLE_SIGNER_EMAIL })}</strong>
                    <p className={styles.note}>{t(`${COPY}.mail.body`)}</p>
                    <div className={styles.actions}>
                        <M3Button variant="filled" icon={<MarkEmailReadOutlined />} onClick={openAgreement}>
                            {t(`${COPY}.mail.open`)}
                        </M3Button>
                    </div>
                </div>
            )}
            {stage === 'agreement' && (
                <>
                    <DpaLegalReader
                        html={agreement}
                        label={versionLabel}
                        contentLanguage={i18n.resolvedLanguage?.split('@')[0]}
                    />
                    <div className={styles.toolbar}>
                        <label className={styles.dpaPracticeConsent} htmlFor={consentId}>
                            <M3Checkbox
                                id={consentId}
                                label={t(`${COPY}.agreement.accept`)}
                                checked={accepted}
                                onChange={setAccepted}
                            />
                            <span aria-hidden="true">{t(`${COPY}.agreement.accept`)}</span>
                        </label>
                        <M3Button variant="filled" onClick={() => setStage('signed')} disabled={!accepted}>
                            {t(`${COPY}.agreement.sign`)}
                        </M3Button>
                    </div>
                </>
            )}
            {stage === 'signed' && (
                <>
                    <output className={styles.note}>{t(`${COPY}.signed.body`, { version })}</output>
                    {version === 1 && (
                        <div className={styles.actions}>
                            <M3Button
                                variant="filled"
                                onClick={() => {
                                    setVersion(2);
                                    setStage('renewal');
                                }}
                            >
                                {t(`${COPY}.signed.republish`)}
                            </M3Button>
                        </div>
                    )}
                </>
            )}
            {stage === 'renewal' && (
                <>
                    <p className={styles.note}>{t(`${COPY}.renewal.versionState`)}</p>
                    <output className={styles.note}>{t(`${COPY}.renewal.${expired ? 'expired' : 'grace'}`)}</output>
                    <div className={styles.actions}>
                        <M3Button variant="outlined" disabled={expired} onClick={() => setExpired(true)}>
                            {t(`${COPY}.renewal.expire`)}
                        </M3Button>
                        <M3Button variant="filled" onClick={openAgreement}>
                            {t(`${COPY}.renewal.open`)}
                        </M3Button>
                    </div>
                </>
            )}
        </div>
    );
};
