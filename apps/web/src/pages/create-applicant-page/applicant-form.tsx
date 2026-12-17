import { Alert, Box, Button, Container, Typography } from '@mui/material';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { VerifiedAddress } from '../../api/addresses.api.js';
import { createApplicant } from '../../api/applicants.api.js';
import { type CompanyDetails, lookupCompany } from '../../api/companies.api.js';
import { routePaths } from '../../app/route-paths.js';
import { reportError } from '../../lib/report-error.js';
import ApplicantFields, {
  type ApplicantContact,
  type ApplicantErrors,
  type ApplicantField,
} from './applicant-fields.js';
import { applicantInputFocusStyles } from './applicant-styles.js';
import {
  isEightDigits,
  validateApplicantForm,
} from './applicant-validation.js';

type ApplicantType = 'business' | 'private';

interface ApplicantFormProps {
  applicantType: ApplicantType;
}

/**
 * Renders the creation form with fields for the chosen applicant type.
 *
 * @param props - Applicant type used to configure the form.
 * @returns The applicant form with address lookup and field validation.
 */
export default function ApplicantForm({
  applicantType,
}: ApplicantFormProps): ReactElement {
  const { t } = useTranslation();
  const isBusiness = applicantType === 'business';
  const title = isBusiness
    ? t('applicantRegistration.businessTitle')
    : t('applicantRegistration.privateTitle');
  const selectedAddressRef = useRef<VerifiedAddress | null>(null);
  const [company, setCompany] = useState<CompanyDetails>();
  const [cvr, setCvr] = useState('');
  const [lookingUpCompany, setLookingUpCompany] = useState(false);
  const [addressVersion, setAddressVersion] = useState(0);
  const [contact, setContact] = useState<ApplicantContact>({
    name: '',
    phoneNumber: '',
    email: '',
  });
  const companyController = useRef<AbortController | null>(null);
  const navigate = useNavigate();
  const [errors, setErrors] = useState<ApplicantErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [received, setReceived] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => () => companyController.current?.abort(), []);

  /**
   * Fetches and fills the company details for the current CVR number.
   * @param value - CVR number entered in the form.
   * @returns A promise that resolves after the lookup attempt
   */
  async function confirmCvr(value: string): Promise<void> {
    companyController.current?.abort();
    companyController.current = null;
    setLookingUpCompany(false);
    const cvrNumber = value.trim();
    if (isSaving || !isEightDigits(cvrNumber)) return;
    const controller = new AbortController();
    companyController.current = controller;
    setLookingUpCompany(true);
    clearError('cvrNumber');
    try {
      const result = await lookupCompany(cvrNumber, controller.signal);
      if (controller.signal.aborted) return;
      setCompany(result);
      setContact({
        name: result.name,
        phoneNumber: result.phoneNumber,
        email: result.email,
      });
      selectedAddressRef.current = result.address;
      setAddressVersion((version) => version + 1);
      setErrors({});
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      reportError('Applicant CVR lookup failed', error);
      setErrors((previous) => ({
        ...previous,
        cvrNumber: t('applicantRegistration.errors.cvrLookup'),
      }));
    } finally {
      if (!controller.signal.aborted) {
        companyController.current = null;
        setLookingUpCompany(false);
      }
    }
  }

  /**
   * Dismisses the validation message when its field changes.
   *
   * @param field - Field whose error should be cleared.
   * @returns Nothing
   */
  function clearError(field: ApplicantField): void {
    setErrors((previous) =>
      previous[field] ? { ...previous, [field]: undefined } : previous,
    );
  }

  /**
   * Updates a contact field and clears its validation error.
   * @param field - Contact field being edited
   * @param value - Current input value
   * @returns Nothing
   */
  function handleContactChange(
    field: keyof ApplicantContact,
    value: string,
  ): void {
    setContact((current) => ({ ...current, [field]: value }));
    clearError(field);
  }

  /**
   * Stores the latest address for submission.
   * @param address - Verified address, or null when the selection is cleared
   * @returns Nothing
   */
  function handleAddressChange(address: VerifiedAddress | null): void {
    selectedAddressRef.current = address;
    clearError('address');
  }

  /**
   * Updates the CVR field and starts its lookup when the number is complete.
   * @param value - Current CVR input
   * @returns Nothing
   */
  function handleCvrChange(value: string): void {
    setCvr(value);
    clearError('cvrNumber');
    void confirmCvr(value);
  }

  /**
   * Validates the form and saves the applicant when all fields are valid.
   *
   * @param event - Submit event for the applicant form.
   * @returns A promise that resolves after validation and any save attempt
   */
  async function handleSubmit(
    event: React.SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (isSaving || companyController.current) return;

    const selectedAddress = selectedAddressRef.current;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get('name') ?? '').trim();
    const email = String(formData.get('email') ?? '').trim();
    const phoneNumber = String(formData.get('phone') ?? '').trim();
    const cvrNumber = cvr.trim();
    const nameInput = form.elements.namedItem('name');
    const nextErrors = validateApplicantForm({
      name,
      nameValid:
        !(nameInput instanceof HTMLInputElement) || nameInput.validity.valid,
      email,
      phoneNumber,
      hasAddress: Boolean(selectedAddress),
      isBusiness,
      cvrNumber,
      verifiedCvr: company?.cvrNumber,
      cvrError: errors.cvrNumber,
      translate: t,
    });

    setErrors(nextErrors);
    setSubmitError(null);
    if (!selectedAddress || Object.keys(nextErrors).length > 0) return;

    setIsSaving(true);
    try {
      await createApplicant({
        name,
        type: applicantType,
        phoneNumber,
        email,
        ...(isBusiness ? { cvrNumber } : {}),
        address: selectedAddress,
      });

      setReceived(true);
    } catch (error) {
      reportError('Applicant registration failed', error);
      setSubmitError(t('applicantRegistration.errors.save'));
    } finally {
      setIsSaving(false);
    }
  }

  if (received) {
    return (
      <Container component="main" id="main-content" maxWidth="md" tabIndex={-1}>
        <title>{title}</title>
        <Typography component="h1" sx={{ mt: 5, mb: 3 }} variant="h4">
          {title}
        </Typography>
        <Alert role="status" severity="info">
          {t('applicantRegistration.received')}
        </Alert>
        <Button
          onClick={() => navigate(routePaths.home)}
          sx={{ mt: 3 }}
          variant="outlined"
        >
          {t('applicantRegistration.backHome')}
        </Button>
      </Container>
    );
  }

  return (
    <Container
      component="main"
      id="main-content"
      maxWidth="md"
      sx={applicantInputFocusStyles}
      tabIndex={-1}
    >
      <title>{title}</title>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ mt: 5 }}>
        <Typography component="h1" sx={{ mb: 4 }} variant="h4">
          {title}
        </Typography>

        <ApplicantFields
          addressVersion={addressVersion}
          contact={contact}
          cvr={cvr}
          errors={errors}
          initialAddress={company?.address ?? undefined}
          isBusiness={isBusiness}
          lookingUpCompany={lookingUpCompany}
          onAddressChange={handleAddressChange}
          onContactChange={handleContactChange}
          onCvrChange={handleCvrChange}
        />

        {submitError && (
          <Typography color="error" role="alert" sx={{ mt: 3 }}>
            {submitError}
          </Typography>
        )}

        <Box
          sx={{
            display: 'flex',
            gap: 2,
            justifyContent: 'flex-end',
            mt: 5,
          }}
        >
          <Button
            onClick={() => navigate(routePaths.home)}
            type="button"
            variant="outlined"
          >
            {t('applicantRegistration.cancel')}
          </Button>

          <Button
            disabled={isSaving || lookingUpCompany}
            type="submit"
            variant="contained"
          >
            {isSaving
              ? t('applicantRegistration.saving')
              : t('applicantRegistration.save')}
          </Button>
        </Box>
      </Box>
    </Container>
  );
}
