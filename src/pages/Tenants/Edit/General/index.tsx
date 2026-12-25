import { useEffect, useRef, useState } from 'react';
import { Form } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'antd/lib/form/Form';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import { snackbar } from '../../../../components/Snackbar';
import { deleteTenantData } from '../../../../api/tenant/deleteTenantData';
import { Card } from '../../../../components/Card';
import { ManagedEntityStatus } from '../../../../components/EntityStatusCard';
import { TileSections } from '../../../../components/TileSections';
import { CardGrid } from '../../../../components/CardGrid';
import { GeneralSettings } from '../../../../components/Tenants/GeneralSettings';
import { useAppConfigContext } from '../../../../context/useAppConfig';
import { useSingleTenantData } from '../../../../hooks/useSingleTenantData';
import { useAddOrUpdateTenant } from '../../../../hooks/useAddOrUpdateTenant.hook';
import { useAddOrUpdateTenantAdmin } from '../../../../hooks/useAddOrUpdateTenantAdmin.hook';
import routePathNames from '../../../../appConfig';
import styles from './styles.module.scss';
import { passwordFormRules } from '../../../../utils/consultantCredentialRules';
import { TenantAdminData } from '../../../../types/TenantAdminData';
import { createTenantSaveErrorHandler } from '../../../../utils/tenantSaveErrorHandler';
import { createUserSaveErrorHandler } from '../../../../utils/userSaveErrorHandler';
import { saveFailureCause } from '../../../../utils/saveFailure';
import { showServerFieldError } from '../../../../utils/showServerFieldError';
import type { ServerErrorField } from '../../../../utils/userSaveErrorMessageKey';
import { M3Button } from '../../../../components/M3Button';
import { OrisoMuiThemeProvider } from '../../../../theme/OrisoMuiThemeProvider';
import { MuiFormField, MuiPasswordFormField } from '../../../../components/mui/MuiFormField';
import { isValidSubdomain } from '../../../../utils/isValidSubdomain';
import { SUBDOMAINS_TECHNICALLY_FINISHED } from '../../../../config/subdomainFeature';
import { TraegerFieldSections } from './TraegerFieldSections';
import { TenantInformationCard } from './TenantInformationCard';
import { TraegerApproval } from '../../../../components/Tenants/TraegerApproval';
import { useUserRoles } from '../../../../hooks/useUserRoles.hook';
import { TenantUnitAdmins } from './TenantUnitAdmins';
import { TraegerContactPersonTile } from './TraegerContactPersonTile';
import { useFailedSubmit } from '../../../../hooks/useFailedSubmit';
import { maxLengthRules, SUBDOMAIN_MAX_LENGTH } from '../../../../utils/formatRules';

/**
 * Which parts the create dialog shows (the edit tile lives in `TenantInformationCard`): with the topic, and
 * with licence and sender. A new Träger needs a licence before counsellors can be created, and the
 * operator fills in what they have in one step; afterwards both are edited in the tab "Weitere".
 */
const CREATE_SECTIONS = ['general', 'sender', 'description', 'topic'] as const;

/** The create form's names for the first admin's fields. */
const ADMIN_FIELDS: Partial<Record<ServerErrorField, string>> = {
    username: 'tenantAdminUsername',
    email: 'tenantAdminEmail',
    password: 'tenantAdminPassword',
};

export const GeneralTenantSettings = () => {
    const { id } = useParams<{ id: string }>();
    const isEditing = id !== 'add';
    const navigate = useNavigate();
    const [form] = useForm();
    const onFinishFailed = useFailedSubmit();
    const { settings } = useAppConfigContext();
    const { t } = useTranslation();
    const { data, isLoading, refetch } = useSingleTenantData({ id, enabled: isEditing });
    const { isSuperAdmin } = useUserRoles();
    // Name & Slogan edits the same name in the neighbouring tile. Without this, saving this card would
    // send the name it loaded with and undo the rename.
    useEffect(() => {
        if (isEditing && data?.name !== undefined) {
            form.setFieldValue('name', data.name);
        }
    }, [isEditing, data?.name, form]);
    const { mutate: createTenantAdmin } = useAddOrUpdateTenantAdmin({ ownsErrorMessages: true });
    // Creating a Träger is two requests (tenant, then its first admin). A second Save while they run
    // would create a second tenant whose admin call fails with "e-mail already taken" (Admin#1206).
    // The ref blocks the second submit synchronously; the state drives the button's busy look.
    const savingRef = useRef(false);
    const [isSaving, setIsSaving] = useState(false);
    const finishSaving = () => {
        savingRef.current = false;
        setIsSaving(false);
    };

    const extractTenantAdminPayload = (formData?: Record<string, any>) => {
        if (!formData) return null;
        const {
            tenantAdminUsername,
            tenantAdminPassword,
            tenantAdminEmail,
            tenantAdminFirstname,
            tenantAdminLastname,
        } = formData;
        if (
            !tenantAdminUsername ||
            !tenantAdminPassword ||
            !tenantAdminEmail ||
            !tenantAdminFirstname ||
            !tenantAdminLastname
        ) {
            return null;
        }
        return {
            username: tenantAdminUsername,
            password: tenantAdminPassword,
            email: tenantAdminEmail,
            firstname: tenantAdminFirstname,
            lastname: tenantAdminLastname,
        };
    };

    const shouldShowSubdomainField = !settings.multitenancyWithSingleDomainEnabled;
    // Creating: no subdomain field while subdomains are not technically finished. The save derives an
    // internal one from the name (useAddOrUpdateTenant). Editing keeps its read-only field.
    const shouldShowSubdomainOnCreate = SUBDOMAINS_TECHNICALLY_FINISHED && shouldShowSubdomainField;

    const saveErrorHandler = createTenantSaveErrorHandler({
        t,
        setFieldError: (name, error) => form.setFields([{ name, errors: [error] }]),
        notifyError: (message) => snackbar.error({ message }),
        canShowSubdomainError: isEditing ? shouldShowSubdomainField : shouldShowSubdomainOnCreate,
    });

    /**
     * The first admin was refused: remove the half-made Träger and keep the form, so the admin
     * corrects the named field and saves again.
     */
    const rollBackTenant = async (tenantId: number, error: unknown) => {
        try {
            await deleteTenantData(tenantId);
        } catch {
            // The Träger exists without an admin: saving again would create a second one.
            finishSaving();
            snackbar.error({ message: t('tenants.message.adminRollbackFailed') });
            navigate(routePathNames.tenants);
            return;
        }
        finishSaving();
        // A server or network failure names no field: say what became of the Träger.
        if (saveFailureCause(error) === 'unreachable') {
            snackbar.error({ message: t('tenants.message.adminFailedNotCreated') });
            return;
        }
        await createUserSaveErrorHandler({
            t,
            notifyError: (message) => snackbar.error({ message }),
            canReassignExistingEmail: true,
            showFieldError: (field, message) => showServerFieldError(form, ADMIN_FIELDS[field] ?? field, message, t),
        })(error as Error | Response);
    };

    const { mutate: update } = useAddOrUpdateTenant({
        id: isEditing ? id : null,
        onSuccess: (rData, submittedFormData) => {
            if (!isEditing) {
                const tenantAdminPayload = extractTenantAdminPayload(submittedFormData as Record<string, any>);
                if (tenantAdminPayload) {
                    const payload = {
                        ...tenantAdminPayload,
                        tenantId: String(rData.id),
                    } as any;
                    const completeSuccess = () => {
                        finishSaving();
                        snackbar.success({ message: t('tenants.created.modal.title') });
                        navigate(routePathNames.tenants);
                    };
                    createTenantAdmin(payload, {
                        onSuccess: completeSuccess,
                        onError: (error) => rollBackTenant(rData.id, error),
                    });
                } else {
                    finishSaving();
                    snackbar.success({ message: t('tenants.created.modal.title') });
                    navigate(routePathNames.tenants);
                }
                return;
            }

            // The licence is no longer edited here (see `TraegerLicenceSenderSettings` in "Weitere").
            snackbar.success({ message: t('tenants.message.update') });
            navigate(routePathNames.tenants);
        },
        onError: (error) => {
            finishSaving();
            saveErrorHandler(error);
        },
    });

    const handleSave = (formData: Record<string, any>, options?: { onError?: () => void }) => {
        // `topic` is frontend-only — strip it before it reaches the mutation.
        const { topic, ...rest } = formData;
        if (!isEditing) {
            if (savingRef.current) return;
            savingRef.current = true;
            setIsSaving(true);
        }
        // The edit card passes `onError`, which reopens it with the typed values.
        update(rest as unknown as TenantAdminData, { onError: () => options?.onError?.() });
    };

    const requiredRule = { required: true, message: t('form.errors.required') };
    // Format and the names TenantService reserves for its own public routes (TenantService#416).
    const subdomainFormatRule = {
        validator: (_rule: unknown, value?: string) =>
            isValidSubdomain(value)
                ? Promise.resolve()
                : Promise.reject(new Error(t('tenants.add.form.subdomain.invalid'))),
    };

    // EDIT MODE: single editable card (migrated to MUI fields)
    if (isEditing) {
        return (
            <OrisoMuiThemeProvider>
                <GeneralSettings
                    tenantId={id}
                    section="masterData"
                    leadingTiles={
                        <CardGrid.Item span={3}>
                            <TenantInformationCard
                                form={form}
                                initialValues={data ? (data as unknown as Record<string, unknown>) : {}}
                                isLoading={isLoading}
                                shouldShowSubdomainField={shouldShowSubdomainField}
                                requiredRule={requiredRule}
                                onSave={handleSave}
                                leading={
                                    <TileSections.Section wide id="traeger-status" title={t('entityStatus.title')}>
                                        <TraegerApproval
                                            tenantId={id}
                                            approved={data?.approved}
                                            canApprove={isSuperAdmin}
                                            onApproved={() => refetch()}
                                        />
                                        <ManagedEntityStatus
                                            embedded
                                            entityKind="tenant"
                                            entityName={data?.name}
                                            entityId={id}
                                            canManage
                                        />
                                    </TileSections.Section>
                                }
                            />
                        </CardGrid.Item>
                    }
                    contactPersonTile={Number(id) > 0 && <TraegerContactPersonTile tenantId={Number(id)} />}
                />
                {/* Keyed by tenant so an open removal dialog cannot survive a tenant change. */}
                <TenantUnitAdmins key={id} tenantId={id} />
            </OrisoMuiThemeProvider>
        );
    }

    // CREATE MODE: one tile with the Träger's parts and the first admin as panels, in a single antd Form
    return (
        <OrisoMuiThemeProvider>
            <Form
                form={form}
                onFinish={(values) => handleSave(values)}
                onFinishFailed={onFinishFailed}
                layout="vertical"
            >
                <CardGrid raster>
                    <CardGrid.Item span={3}>
                        <Card
                            titleKey="tenants.add.mainTenantTitle"
                            headerIcon={<BusinessOutlinedIcon />}
                            variant="dialog"
                            autoHeight
                            className={styles.createCard}
                            footer={
                                <>
                                    <M3Button onClick={() => navigate(routePathNames.tenants)} disabled={isSaving}>
                                        {t('card.edit.cancel')}
                                    </M3Button>
                                    <M3Button onClick={() => form.submit()} loading={isSaving}>
                                        {t('card.edit.save')}
                                    </M3Button>
                                </>
                            }
                        >
                            <TraegerFieldSections
                                subdomain={{
                                    visible: shouldShowSubdomainOnCreate,
                                    editable: true,
                                    rules: [subdomainFormatRule, ...maxLengthRules(t, SUBDOMAIN_MAX_LENGTH)],
                                }}
                                requiredRule={requiredRule}
                                sections={CREATE_SECTIONS}
                                withLicence
                            >
                                <TileSections.Section id="traeger-first-admin" title={t('tenants.add.adminCardTitle')}>
                                    <div className={styles.fields}>
                                        <div className={styles.fieldGroup}>
                                            <MuiFormField
                                                name="tenantAdminUsername"
                                                label={t('tenantAdmins.form.username')}
                                                placeholder={t('placeholder.username')}
                                                required
                                                rules={[
                                                    requiredRule,
                                                    {
                                                        pattern: /^[a-z0-9_-]+$/,
                                                        message: t('message.error.username.format'),
                                                    },
                                                ]}
                                            />
                                        </div>
                                        <div className={`${styles.fieldGroup} ${styles.fieldGroupLongHint}`}>
                                            <MuiPasswordFormField
                                                name="tenantAdminPassword"
                                                label={t('tenantAdmins.form.password')}
                                                placeholder={t('placeholder.password')}
                                                helpText={t('tenantAdmins.form.password.hint')}
                                                required
                                                rules={[requiredRule, ...passwordFormRules(t)]}
                                            />
                                        </div>
                                        <div className={styles.fieldGroup}>
                                            <MuiFormField
                                                name="tenantAdminEmail"
                                                label={t('email')}
                                                placeholder={t('placeholder.email')}
                                                type="email"
                                                required
                                                rules={[
                                                    requiredRule,
                                                    {
                                                        type: 'email',
                                                        message: t('message.error.email.incorrect'),
                                                    },
                                                ]}
                                            />
                                        </div>
                                        <div className={styles.fieldGroup}>
                                            <MuiFormField
                                                name="tenantAdminFirstname"
                                                label={t('firstname')}
                                                placeholder={t('placeholder.firstname')}
                                                required
                                                rules={[requiredRule]}
                                            />
                                        </div>
                                        <div className={styles.fieldGroup}>
                                            <MuiFormField
                                                name="tenantAdminLastname"
                                                label={t('lastname')}
                                                placeholder={t('placeholder.lastname')}
                                                required
                                                rules={[requiredRule]}
                                            />
                                        </div>
                                    </div>
                                </TileSections.Section>
                            </TraegerFieldSections>
                        </Card>
                    </CardGrid.Item>
                </CardGrid>
            </Form>
        </OrisoMuiThemeProvider>
    );
};
