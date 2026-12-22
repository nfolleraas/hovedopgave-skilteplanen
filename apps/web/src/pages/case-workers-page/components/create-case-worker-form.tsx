import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import type { FormEvent, ReactElement, ReactNode, RefObject } from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CaseWorkerSaveError,
  createCaseWorker,
  createFirstSuperUser,
  updateCaseWorker,
} from '../../../api/case-workers.api.js';
import type {
  CaseWorker,
  CaseWorkerInput,
} from '../../../types/case-worker.types.js';

type Field = 'name' | 'employeeNumber' | 'email' | 'phoneNumber';

interface Props {
  administratorMunicipalityId?: number;
  onCancel: () => void;
  onSaved: (worker: CaseWorker) => void;
  worker?: CaseWorker;
  firstSuperUserMunicipalityId?: number;
  municipalityName?: string;
  municipalityDetails?: ReactNode;
}

const employeeNumberPattern = /^[a-zA-Z0-9]{1,10}$/;
const namePattern = /^[\p{L}\p{M} '\u2019-]+$/u;
const emailPattern =
  /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Validates caseworker details and returns invalid fields in focus order.
 * @param input - The submitted caseworker details
 * @param worker - Existing account with its identity ownership, if editing.
 * @returns The fields that failed validation
 */
function validateCaseWorker(
  input: CaseWorkerInput,
  worker: CaseWorker | undefined,
): Field[] {
  const errors: Field[] = [];
  if (
    !worker?.identityManaged &&
    (!namePattern.test(input.name) || !/\p{L}/u.test(input.name))
  )
    errors.push('name');
  if (!worker && !employeeNumberPattern.test(input.employeeNumber))
    errors.push('employeeNumber');
  if (!worker?.identityManaged && !emailPattern.test(input.email))
    errors.push('email');
  if (!/^\d{8}$/.test(input.phoneNumber)) errors.push('phoneNumber');
  return errors;
}

/**
 * Saves a caseworker through the endpoint that matches the dialog mode.
 * @param input - The validated caseworker fields
 * @param worker - The existing worker when editing
 * @param administratorMunicipalityId - The municipality selected for management.
 * @param firstSuperUserMunicipalityId - The municipality receiving its first superuser
 * @returns The saved caseworker
 */
async function saveCaseWorker(
  input: CaseWorkerInput,
  worker: CaseWorker | undefined,
  firstSuperUserMunicipalityId: number | undefined,
  administratorMunicipalityId: number | undefined,
): Promise<CaseWorker> {
  if (worker) {
    return updateCaseWorker(
      worker.employeeNumber,
      {
        ...(worker.identityManaged
          ? {}
          : { name: input.name, email: input.email }),
        phoneNumber: input.phoneNumber,
        isSuperUser: input.isSuperUser,
      },
      administratorMunicipalityId,
    );
  }

  if (firstSuperUserMunicipalityId !== undefined) {
    return createFirstSuperUser(firstSuperUserMunicipalityId, input);
  }

  return createCaseWorker(input, administratorMunicipalityId);
}

/**
 * Selects the error message appropriate for a failed save.
 * @param error - The rejected API request
 * @param editing - Whether existing caseworker details were being updated
 * @returns The message code to show in the dialog
 */
function saveErrorCode(
  error: unknown,
  editing: boolean,
): CaseWorkerSaveError['code'] {
  if (error instanceof CaseWorkerSaveError) return error.code;
  return editing ? 'updateSaveError' : 'saveError';
}

/**
 * Provides a dialog for creating or editing a caseworker.
 * @param props - The save and cancel handlers and optional caseworker to edit
 * @returns The caseworker form dialog
 */
export default function CreateCaseWorkerForm({
  administratorMunicipalityId,
  firstSuperUserMunicipalityId,
  municipalityName,
  municipalityDetails,
  onCancel,
  onSaved,
  worker,
}: Props): ReactElement {
  const { t } = useTranslation();
  const [invalid, setInvalid] = useState<Field[]>([]);
  const [failure, setFailure] = useState<CaseWorkerSaveError['code']>();
  const [saving, setSaving] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);

  /**
   * Moves focus to the first field after the dialog opens.
   * @returns Nothing
   */
  function focusFirstField(): void {
    nameInput.current?.focus();
  }

  /**
   * Submits valid caseworker details or focuses the first invalid field.
   * @param event - The form submission event
   * @returns Nothing
   */
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {
      name: String(data.get('name') ?? '')
        .trim()
        .normalize('NFC'),
      employeeNumber:
        worker?.employeeNumber ??
        String(data.get('employeeNumber') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      phoneNumber: String(data.get('phoneNumber') ?? ''),
      isSuperUser: data.has('isSuperUser'),
    };

    const errors = validateCaseWorker(input, worker);

    setInvalid(errors);
    setFailure(undefined);
    if (errors.length) {
      const firstInvalid = form.elements.namedItem(errors[0]);
      if (firstInvalid instanceof HTMLElement) firstInvalid.focus();
      return;
    }

    setSaving(true);
    try {
      onSaved(
        await saveCaseWorker(
          input,
          worker,
          firstSuperUserMunicipalityId,
          administratorMunicipalityId,
        ),
      );
    } catch (error) {
      setFailure(saveErrorCode(error, Boolean(worker)));
    } finally {
      setSaving(false);
    }
  }

  const failureMessages = {
    duplicateEmployeeNumber: t('caseworker.management.duplicateEmployeeNumber'),
    duplicateEmail: t('caseworker.management.duplicateEmail'),
    lastSuperUser: t('caseworker.management.lastSuperUser'),
    superUserExists: t('municipality.create.superUserExists'),
    saveForbidden: t('caseworker.management.saveForbidden'),
    saveNotFound: t('caseworker.management.saveNotFound'),
    saveUnavailable:
      firstSuperUserMunicipalityId === undefined
        ? t('caseworker.management.saveUnavailable')
        : t('municipality.create.superUserUnavailable'),
    updateSaveError: t('caseworker.management.updateSaveError'),
    saveError: t('caseworker.management.saveError'),
  };

  return (
    <Dialog
      aria-describedby={
        municipalityName ? 'create-caseworker-municipality' : undefined
      }
      aria-labelledby="create-caseworker-title"
      fullWidth
      maxWidth="sm"
      onClose={saving ? undefined : onCancel}
      open
      slotProps={{ transition: { onEntered: focusFirstField } }}
    >
      <DialogTitle id="create-caseworker-title">
        {worker
          ? t('caseworker.management.update')
          : firstSuperUserMunicipalityId === undefined
            ? t('caseworker.management.create')
            : t('municipality.create.firstSuperUser')}
      </DialogTitle>
      <form noValidate onSubmit={handleSubmit}>
        <DialogContent dividers>
          <Stack spacing={2}>
            {municipalityName && (
              <Typography id="create-caseworker-municipality">
                {municipalityName}
              </Typography>
            )}
            {municipalityDetails}
            {worker?.identityManaged && (
              <Alert severity="info">{t('profile.managedIdentity')}</Alert>
            )}
            {failure && (
              <Alert severity="error">{failureMessages[failure]}</Alert>
            )}
            <CaseWorkerFields
              canAssignSuperUser={firstSuperUserMunicipalityId === undefined}
              invalid={invalid}
              nameInput={nameInput}
              worker={worker}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button disabled={saving} onClick={onCancel} variant="outlined">
            {t('caseworker.management.cancel')}
          </Button>
          <Button disabled={saving} type="submit" variant="contained">
            {saving
              ? t('caseworker.management.saving')
              : worker
                ? t('caseworker.management.save')
                : t('caseworker.management.submit')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/**
 * Renders the caseworker details and optional superuser control.
 * @param props - The worker, validation state, and available form controls
 * @returns The fields inside the caseworker dialog
 */
function CaseWorkerFields({
  canAssignSuperUser,
  invalid,
  nameInput,
  worker,
}: {
  canAssignSuperUser: boolean;
  invalid: Field[];
  nameInput: RefObject<HTMLInputElement | null>;
  worker?: CaseWorker;
}): ReactElement {
  const { t } = useTranslation();

  return (
    <>
      <TextField
        autoComplete="name"
        defaultValue={worker?.name}
        error={invalid.includes('name')}
        helperText={
          invalid.includes('name') && t('caseworker.management.invalidName')
        }
        inputRef={nameInput}
        label={t('caseworker.management.name')}
        name="name"
        required
        slotProps={{ input: { readOnly: worker?.identityManaged } }}
      />
      <TextField
        defaultValue={worker?.employeeNumber}
        disabled={Boolean(worker)}
        error={invalid.includes('employeeNumber')}
        helperText={t('caseworker.management.employeeNumberHelp')}
        label={t('caseworker.management.employeeNumber')}
        name="employeeNumber"
        required
      />
      <TextField
        autoComplete="email"
        defaultValue={worker?.email}
        error={invalid.includes('email')}
        helperText={
          invalid.includes('email') && t('caseworker.management.invalidEmail')
        }
        label={t('caseworker.management.email')}
        name="email"
        required
        slotProps={{ input: { readOnly: worker?.identityManaged } }}
        type="email"
      />
      <TextField
        autoComplete="tel-national"
        defaultValue={worker?.phoneNumber}
        error={invalid.includes('phoneNumber')}
        helperText={
          invalid.includes('phoneNumber') &&
          t('caseworker.management.invalidPhoneNumber')
        }
        label={t('caseworker.management.phoneNumber')}
        name="phoneNumber"
        required
        type="tel"
      />
      {canAssignSuperUser && (
        <FormControlLabel
          control={
            <Switch defaultChecked={worker?.isSuperUser} name="isSuperUser" />
          }
          label={t('caseworker.management.grantSuperUser')}
        />
      )}
    </>
  );
}
