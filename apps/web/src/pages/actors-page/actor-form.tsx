import {
  Alert,
  Autocomplete,
  Box,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
} from '@mui/material';
import { isAxiosError } from 'axios';
import type { ReactElement } from 'react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { VerifiedAddress } from '../../api/addresses.api.js';
import {
  CompanyLookupError,
  type CompanySuggestion,
  lookupCompany,
  searchCompanies,
} from '../../api/companies.api.js';
import { AddressSearch } from '../../components/ui/address-search/address-search.js';
import { CvrLookup } from '../../components/ui/cvr-lookup/cvr-lookup.js';
import { reportError } from '../../lib/report-error.js';
import {
  type ActorFeedback,
  type ActorFeedbackKey,
  type ActorFormProps,
  ActorRole,
  actorRoles,
  type CreateActorErrors,
  type CreateActorValues,
} from './actor.types.js';
import {
  toActorSubmission,
  validateActorCvr,
  validateCreateActor,
} from './create-actor-form.validation.js';

/**
 * Renders the form for creating or updating an application actor.
 * @param props - The actor, application type, and editor callbacks
 * @returns The actor editor form
 */
export function ActorForm({
  applicationType,
  initialActor,
  onCancel,
  onSave,
}: ActorFormProps): ReactElement {
  const { t } = useTranslation();
  const roleLabels: Record<ActorRole, string> = {
    [ActorRole.Supplier]: t('actors.roles.Supplier'),
    [ActorRole.Contractor]: t('actors.roles.Contractor'),
    [ActorRole.NetworkOperator]: t('actors.roles.NetworkOperator'),
    [ActorRole.ProjectCoordinator]: t('actors.roles.ProjectCoordinator'),
    [ActorRole.Private]: t('actors.roles.Private'),
  };
  const [values, setValues] = useState<CreateActorValues>(() =>
    initialActor
      ? {
          role: initialActor.role,
          name: initialActor.name,
          phoneNumber: initialActor.phoneNumber,
          email: initialActor.email,
          address: initialActor.address,
          addressId: initialActor.address.uuid,
          cvrNumber: initialActor.cvrNumber ?? '',
          department: initialActor.department ?? '',
        }
      : {
          role: '',
          name: '',
          phoneNumber: '',
          email: '',
          address: null,
          addressId: null,
          cvrNumber: '',
          department: '',
        },
  );
  const [errors, setErrors] = useState<CreateActorErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<ActorFeedbackKey>();
  const [lookingUpCompany, setLookingUpCompany] = useState(false);
  const [companyError, setCompanyError] = useState<ActorFeedbackKey>();
  const [companyNotice, setCompanyNotice] = useState<ActorFeedbackKey>();
  const [addressVersion, setAddressVersion] = useState(0);
  const companyController = useRef<AbortController | null>(null);
  const isMounted = useRef(false);
  const roleInput = useRef<{ focus: () => void } | null>(null);

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CompanySuggestion[]>([]);
  const [searchFailed, setSearchFailed] = useState(false);

  useEffect(() => {
    if (!query || values.role === ActorRole.Private) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const matches = await searchCompanies(query, controller.signal);
        if (!controller.signal.aborted) setSuggestions(matches);
      } catch (error) {
        if (controller.signal.aborted) return;
        reportError('Company search failed', error);
        setSearchFailed(true);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, values.role]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      companyController.current?.abort();
    };
  }, []);

  /**
   * Translates feedback using the language selected for this render.
   * @param feedback - The stored message key or nested verification message
   * @returns The localized feedback, if present
   */
  function translateFeedback(feedback?: ActorFeedback): string | undefined {
    if (!feedback) return undefined;
    if (typeof feedback === 'string') return t(feedback);
    return t('actors.form.cvrVerificationRequired', {
      message: t(feedback.messageKey),
    });
  }

  /**
   * Updates an actor field and clears obsolete validation or lookup state.
   * @param field - The field to update
   * @param value - The new field value
   * @returns Nothing
   */
  function change(
    field: Exclude<keyof CreateActorValues, 'address' | 'addressId'>,
    value: string,
  ): void {
    if (field === 'cvrNumber' || field === 'role') {
      setQuery('');
      setSuggestions([]);
      setSearchFailed(false);
      companyController.current?.abort();
      setLookingUpCompany(false);
      setCompanyError(undefined);
      setCompanyNotice(undefined);
    }
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  /**
   * Fills the actor form from a selected or manually entered CVR number.
   * @param cvrNumber - The company identifier to resolve
   * @returns A promise that settles after the lookup
   */
  async function confirmCvr(
    cvrNumber = values.cvrNumber.trim(),
  ): Promise<void> {
    if (saving || lookingUpCompany || values.role === ActorRole.Private) return;
    if (!/^\d{8}$/.test(cvrNumber)) {
      setErrors((current) => ({
        ...current,
        cvrNumber: 'actors.form.eightDigits',
      }));
      return;
    }
    companyController.current?.abort();
    const controller = new AbortController();
    companyController.current = controller;
    setLookingUpCompany(true);
    setCompanyError(undefined);
    setCompanyNotice(undefined);
    try {
      const company = await lookupCompany(cvrNumber, controller.signal);
      if (controller.signal.aborted) return;
      setValues((current) => ({
        ...current,
        cvrNumber,
        name: company.name,
        phoneNumber: company.phoneNumber,
        email: company.email,
        address: company.address,
        addressId: company.addressId,
      }));
      setAddressVersion((current) => current + 1);
      setErrors((current) => ({
        ...current,
        cvrNumber: undefined,
        name: undefined,
        phoneNumber: undefined,
        email: undefined,
        address: undefined,
      }));
      setCompanyNotice('actors.form.companyLoaded');
    } catch (error: unknown) {
      if (!controller.signal.aborted) {
        reportError('Company lookup failed', error);
        setCompanyError(
          error instanceof CompanyLookupError
            ? error.translationKey
            : 'actors.form.companyLoadFailed',
        );
      }
    } finally {
      if (!controller.signal.aborted) setLookingUpCompany(false);
    }
  }

  /**
   * Stores the selected address and clears its validation error.
   * @param address - The selected address, if any
   * @param addressId - The selected address identifier, if any
   * @returns Nothing
   */
  function changeAddress(
    address: VerifiedAddress | null,
    addressId: string | null,
  ): void {
    setValues((current) => ({ ...current, address, addressId }));
    setErrors((current) => ({ ...current, address: undefined }));
  }

  /**
   * Validates and saves the actor form without navigating away.
   * @param event - The form submission event
   * @returns A promise that settles after the save attempt
   */
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving || lookingUpCompany) return;
    const nextErrors = validateCreateActor(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const firstInvalid = Object.keys(nextErrors)[0];
      if (firstInvalid === 'role') {
        roleInput.current?.focus();
      } else {
        event.currentTarget
          .querySelector<HTMLElement>(`[name="${firstInvalid}"]`)
          ?.focus();
      }
      return;
    }
    setSaving(true);
    setSaveError(undefined);
    try {
      const cvrError = await validateActorCvr(values);
      // Dismissing the editor during verification must not trigger a write.
      if (!isMounted.current) return;
      if (cvrError) {
        setErrors((current) => ({ ...current, cvrNumber: cvrError }));
        return;
      }
      await onSave(toActorSubmission(values));
    } catch (error: unknown) {
      if (
        initialActor &&
        isAxiosError(error) &&
        error.response?.status === 404
      ) {
        setSaveError('actors.errors.notFound');
        return;
      }
      if (
        isAxiosError<{ field?: unknown; message?: unknown }>(error) &&
        error.response?.status === 409
      ) {
        const { field } = error.response.data;
        if (field === 'cvrNumber' || field === 'email') {
          setErrors((current) => ({
            ...current,
            [field]:
              field === 'cvrNumber'
                ? 'actors.form.duplicateCvr'
                : 'actors.form.duplicateEmail',
          }));
          return;
        }
      }
      reportError('Saving actor failed', error);
      setSaveError('actors.form.saveFailed');
    } finally {
      setSaving(false);
    }
  }

  /**
   * Renders an actor field with its required status and validation feedback.
   * @param name - The form field name
   * @param label - The visible field label
   * @param placeholder - The optional input hint
   * @returns The actor text field
   */
  function field(
    name: Exclude<keyof CreateActorValues, 'role' | 'address' | 'addressId'>,
    label: string,
    placeholder?: string,
  ): ReactElement {
    const digits = ['phoneNumber', 'cvrNumber'].includes(name);
    return (
      <TextField
        autoComplete={
          name === 'name'
            ? values.role && values.role !== ActorRole.Private
              ? 'organization'
              : 'name'
            : name === 'phoneNumber'
              ? 'tel-national'
              : name === 'email'
                ? 'email'
                : 'off'
        }
        disabled={saving || lookingUpCompany}
        error={Boolean(errors[name])}
        fullWidth
        helperText={translateFeedback(errors[name])}
        label={label}
        name={name}
        onBlur={
          name === 'email'
            ? () =>
                setErrors((current) => ({
                  ...current,
                  email: validateCreateActor(values).email,
                }))
            : undefined
        }
        onChange={(event) => change(name, event.target.value)}
        placeholder={placeholder}
        required={name !== 'department'}
        size="small"
        slotProps={{
          htmlInput: digits
            ? { inputMode: 'numeric', maxLength: 8 }
            : undefined,
        }}
        type={
          name === 'email' ? 'email' : name === 'phoneNumber' ? 'tel' : 'text'
        }
        value={values[name]}
      />
    );
  }

  return (
    <Paper
      aria-busy={saving || lookingUpCompany}
      component="form"
      elevation={0}
      noValidate
      onSubmit={submit}
      sx={{
        border: 1,
        borderColor: 'divider',
        borderRadius: 3,
        boxShadow: 2,
        overflow: 'hidden',
      }}
    >
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        {saveError && (
          <Alert
            closeText={t('common.close')}
            onClose={() => setSaveError(undefined)}
            severity="error"
            sx={{ mb: 3 }}
          >
            {t(saveError)}
          </Alert>
        )}
        <Box
          sx={{
            display: 'grid',
            gap: 3,
            alignItems: 'start',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              sm: 'repeat(2, minmax(0, 1fr))',
            },
          }}
        >
          <TextField
            disabled={saving || Boolean(initialActor)}
            error={Boolean(errors.role)}
            fullWidth
            helperText={translateFeedback(errors.role)}
            inputRef={roleInput}
            label={t('actors.role')}
            name="role"
            onChange={(event) => change('role', event.target.value)}
            required
            select
            size="small"
            sx={{
              gridColumn: '1 / -1',
              maxWidth: 320,
            }}
            value={values.role}
          >
            {actorRoles
              .filter((role) => {
                if (role === ActorRole.Supplier) {
                  return applicationType === 'RoadUsePermitEvent';
                }
                if (role === ActorRole.NetworkOperator) {
                  return (
                    applicationType !== 'RoadUsePermit' &&
                    applicationType !== 'RoadUsePermitEvent'
                  );
                }
                return (
                  role !== ActorRole.Contractor ||
                  applicationType !== 'RoadUsePermitEvent'
                );
              })
              .map((role) => (
                <MenuItem key={role} value={role}>
                  {roleLabels[role]}
                </MenuItem>
              ))}
          </TextField>
          {companyNotice && (
            <Alert
              closeText={t('common.close')}
              onClose={() => setCompanyNotice(undefined)}
              severity="info"
              sx={{ gridColumn: '1 / -1' }}
            >
              {t(companyNotice)}
            </Alert>
          )}
          {values.role !== ActorRole.Private && (
            <Box sx={{ gridColumn: '1' }}>
              <Autocomplete<CompanySuggestion, false, false, true>
                disabled={saving || lookingUpCompany}
                filterOptions={(options) => options}
                freeSolo
                getOptionKey={(option) =>
                  typeof option === 'string' ? option : option.cvrNumber
                }
                getOptionLabel={(option) =>
                  typeof option === 'string' ? option : option.name
                }
                inputValue={values.name}
                onChange={(_, option) => {
                  if (!option || typeof option === 'string') return;
                  change('name', option.name);
                  change('cvrNumber', option.cvrNumber);
                  void confirmCvr(option.cvrNumber);
                }}
                onInputChange={(_, name, reason) => {
                  if (reason !== 'input' && reason !== 'clear') return;
                  change('name', name);
                  setQuery(name.trim());
                  setSuggestions([]);
                  setSearchFailed(false);
                }}
                options={suggestions}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    error={Boolean(errors.name)}
                    helperText={
                      translateFeedback(errors.name) ??
                      (searchFailed
                        ? t('actors.companySearchFailed')
                        : undefined)
                    }
                    label={t('actors.name')}
                    name="name"
                    placeholder={t('applicantRegistration.businessName')}
                    required
                  />
                )}
                renderOption={({ key, ...props }, option) => (
                  <li key={key} {...props}>
                    {option.name} · {option.cvrNumber}
                  </li>
                )}
                size="small"
              />
            </Box>
          )}
          {values.role === ActorRole.Private ? (
            field('name', t('actors.name'), t('applicantRegistration.fullName'))
          ) : (
            <CvrLookup
              disabled={saving}
              error={translateFeedback(errors.cvrNumber)}
              loading={lookingUpCompany}
              onChange={(value) => change('cvrNumber', value)}
              onConfirm={() => void confirmCvr()}
              value={values.cvrNumber}
            />
          )}
          {companyError && (
            <Alert
              closeText={t('common.close')}
              onClose={() => setCompanyError(undefined)}
              severity="error"
              sx={{ gridColumn: '1 / -1' }}
            >
              {t(companyError)}
            </Alert>
          )}
          <Box
            sx={{
              gridColumn: values.role === ActorRole.Private ? 'auto' : '1',
            }}
          >
            {field('phoneNumber', t('actors.phoneNumber'))}
          </Box>
          {field(
            'email',
            t('actors.email'),
            t('applicantRegistration.emailPlaceholder'),
          )}
          {values.role !== ActorRole.Private &&
            field('department', t('actors.department'))}
          <AddressSearch
            disabled={saving || lookingUpCompany}
            error={translateFeedback(errors.address)}
            initialAddress={values.address ?? undefined}
            initialAddressId={values.addressId ?? undefined}
            key={addressVersion}
            onChange={changeAddress}
          />
        </Box>
      </Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{
          bgcolor: 'grey.100',
          borderTop: 1,
          borderColor: 'divider',
          justifyContent: 'flex-end',
          p: { xs: 2, md: 3 },
        }}
      >
        <Button
          color="secondary"
          disabled={saving}
          onClick={onCancel}
          sx={{
            minHeight: 42,
          }}
          variant="contained"
        >
          {t('applicantRegistration.cancel')}
        </Button>
        <Button
          disabled={saving || lookingUpCompany}
          sx={{ minHeight: 42 }}
          type="submit"
          variant="contained"
        >
          {saving
            ? initialActor
              ? t('actors.form.updatingActor')
              : t('actors.form.savingActor')
            : initialActor
              ? t('actors.form.updateActor')
              : t('actors.form.saveActor')}
        </Button>
      </Stack>
    </Paper>
  );
}
