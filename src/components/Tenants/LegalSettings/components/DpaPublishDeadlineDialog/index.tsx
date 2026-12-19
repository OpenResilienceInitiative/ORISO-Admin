import { Form, Space } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { FieldGrid } from '../../../../FieldGrid';
import { DialogButton, Modal } from '../../../../Modal';
import { MuiCalendarDateField, calendarDateToIso } from '../../../../mui/MuiCalendarDateField';
import { MuiFormField } from '../../../../mui/MuiFormField';
import { berlinSigningDeadline, DPA_SIGNING_TIME_ZONE } from '../../../../../utils/dpaSigningDeadline';

export const DpaPublishDeadlineDialog = ({
    onConfirm,
    onCancel,
    publishing = false,
}: {
    onConfirm: (signingDeadlineAt: string) => void;
    onCancel: () => void;
    publishing?: boolean;
}) => {
    const { t } = useTranslation();
    const [form] = Form.useForm<{ date: string; time: string }>();
    const dateInput = Form.useWatch('date', form) ?? '';
    const clearErrors = () =>
        form.setFields([
            { name: 'date', errors: [] },
            { name: 'time', errors: [] },
        ]);
    const confirm = () => {
        const date = calendarDateToIso(form.getFieldValue('date') ?? '');
        const time = (form.getFieldValue('time') ?? '').trim();
        const deadline = berlinSigningDeadline(`${date}T${time}`);
        if (!deadline) {
            form.setFields([
                {
                    name: date && !/^\d{2}:\d{2}$/.test(time) ? 'time' : 'date',
                    errors: [t('legal.dpa.deadline.invalid')],
                },
            ]);
            return;
        }
        onConfirm(deadline);
    };
    return (
        <Modal
            titleKey="legal.dpa.deadline.publishTitle"
            descriptionKey="legal.dpa.deadline.publishDescription"
            onClose={() => {
                if (!publishing) onCancel();
            }}
            closable={!publishing}
            maskClosable={!publishing}
            keyboard={!publishing}
            footer={
                <Space>
                    <DialogButton onClick={onCancel} disabled={publishing}>
                        {t('cancel')}
                    </DialogButton>
                    <DialogButton primary loading={publishing} onClick={confirm}>
                        {t('legal.m3Editor.publish')}
                    </DialogButton>
                </Space>
            }
        >
            <Form form={form} onValuesChange={clearErrors} initialValues={{ date: '', time: '' }}>
                <FieldGrid maxColumns={2} minColumnWidth={180}>
                    <MuiCalendarDateField
                        name="date"
                        label={t('legal.dpa.deadline.input')}
                        value={dateInput}
                        today={dayjs().tz(DPA_SIGNING_TIME_ZONE).format('DD.MM.YYYY')}
                        onSelect={(date) => {
                            form.setFieldValue('date', date);
                            clearErrors();
                        }}
                        disabled={publishing}
                        helpText={t('legal.dpa.deadline.zone')}
                        inputProps={{ required: true, autoFocus: true }}
                    />
                    <MuiFormField
                        name="time"
                        label={t('openingHours.time')}
                        disabled={publishing}
                        placeholder="HH:mm"
                        inputProps={{ required: true }}
                    />
                </FieldGrid>
            </Form>
        </Modal>
    );
};
