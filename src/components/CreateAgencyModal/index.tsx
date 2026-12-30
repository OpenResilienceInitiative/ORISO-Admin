import { Button, Form, Tooltip } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import DomainAddOutlinedIcon from '@mui/icons-material/DomainAddOutlined';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { snackbar } from '../Snackbar';
import { UnsavedChangesModal } from '../CardEditable/components/UnsavedChanges';
import { FormInputField } from '../FormInputField';
import { Modal, DialogButton } from '../Modal';
import { useAgencyUpdate } from '../../hooks/useAgencyUpdate';
import { AgencyData } from '../../types/agency';
import { extractApiErrorMessage } from '../../utils/extractApiErrorMessage';
import styles from './styles.module.scss';
import { HintText } from '../HintText';
import { useFailedSubmit } from '../../hooks/useFailedSubmit';
import { postcodeRules } from '../../utils/formatRules';

interface CreateAgencyModalProps {
    /**
     * Tenant the new agency will belong to. The trigger button is disabled
     * until a tenant is known (superadmins must pick one in the form first).
     */
    tenantId?: string | number;
    disabled?: boolean;
    onSuccess: (agency: Partial<AgencyData>) => void;
}

export const CreateAgencyModal = ({ tenantId, disabled, onSuccess }: CreateAgencyModalProps) => {
    const { t } = useTranslation();
    const [form] = Form.useForm();
    const onFinishFailed = useFailedSubmit({ formName: 'createAgency' });
    const [open, setOpen] = useState(false);
    const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
    const { mutate, isPending } = useAgencyUpdate('add');

    const hasTenant = tenantId !== undefined && tenantId !== null && `${tenantId}` !== '' && `${tenantId}` !== '0';

    const closeModal = () => {
        setOpen(false);
        setShowUnsavedWarning(false);
        form.resetFields();
    };

    // X, Esc, mask click and the cancel button all funnel through here; a
    // touched form gets the unsaved-changes warning instead of silently closing.
    const requestClose = () => {
        if (form.isFieldsTouched()) {
            setShowUnsavedWarning(true);
            return;
        }
        closeModal();
    };

    const onFinish = (values: Record<string, unknown>) => {
        mutate(
            {
                ...values,
                tenantId: Number(tenantId),
                // No consultant assigned yet, so the agency starts invisible in registration.
                offline: true,
                postCodes: [{ from: '00000', until: '99999' }],
            },
            {
                onSuccess: (agency) => {
                    const created = agency as Partial<AgencyData>;
                    snackbar.success({ content: t('message.agency.add'), duration: 3 });
                    // The modal stays in its page; the warning names what is missing on the new centre.
                    if (created?.postCodeRangesFailed) {
                        snackbar.warning({ message: t('message.agency.postCodeRangesFailed') });
                    }
                    closeModal();
                    onSuccess(created);
                },
                onError: async (error) => {
                    const content = await extractApiErrorMessage(error);
                    snackbar.notify({
                        severity: 'error',
                        title: t('notify.title.agency') as string,
                        description: content,
                    });
                },
            },
        );
    };

    const button = (
        <Button
            type="dashed"
            icon={<PlusOutlined />}
            block
            disabled={disabled || !hasTenant}
            onClick={() => setOpen(true)}
        >
            {t('counselor.form.createAgency.button')}
        </Button>
    );

    return (
        <>
            {!hasTenant && !disabled ? (
                <Tooltip title={t('counselor.form.createAgency.tenantFirst')}>
                    {/* span wrapper so the tooltip also works on the disabled button */}
                    <span style={{ display: 'block' }}>{button}</span>
                </Tooltip>
            ) : (
                button
            )}
            {open && (
                <Modal
                    titleKey="counselor.form.createAgency.title"
                    icon={<DomainAddOutlinedIcon />}
                    footer={
                        <div className={styles.footerActions}>
                            <DialogButton onClick={requestClose} disabled={isPending}>
                                {t('btn.cancel')}
                            </DialogButton>
                            <DialogButton primary loading={isPending} onClick={() => form.submit()}>
                                {t('counselor.form.createAgency.confirm')}
                            </DialogButton>
                        </div>
                    }
                    onClose={requestClose}
                >
                    {/* disabled={false} keeps the outer (read-only) form context from disabling these fields */}
                    {/* onFinish also fires on Enter inside a field, not only via the OK button */}
                    <Form
                        name="createAgency"
                        form={form}
                        layout="vertical"
                        size="large"
                        disabled={false}
                        onFinish={onFinish}
                        onFinishFailed={onFinishFailed}
                    >
                        <HintText>{t('counselor.form.createAgency.offlineHint')}</HintText>
                        <br />
                        <FormInputField
                            name="name"
                            labelKey="agency.edit.general.general_information.name"
                            placeholderKey="agency.edit.general.general_information.name"
                            required
                            autoFocus
                        />
                        <FormInputField
                            name="postcode"
                            labelKey="agency.edit.general.address.postcode"
                            placeholderKey="agency.edit.general.address.postcode"
                            required
                            maxLength={5}
                            rules={postcodeRules(t)}
                        />
                        <FormInputField
                            name="city"
                            labelKey="agency.edit.general.address.city"
                            placeholderKey="agency.edit.general.address.city"
                            required
                        />
                    </Form>
                </Modal>
            )}
            {showUnsavedWarning && (
                <UnsavedChangesModal onConfirm={closeModal} onClose={() => setShowUnsavedWarning(false)} />
            )}
        </>
    );
};
