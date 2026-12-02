import {
  Alert,
  Box,
  Button,
  Container,
  TextField,
  Typography,
} from '@mui/material';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { VerifiedAddress } from '../../api/addresses.api.js';
import { type CompanyDetails, lookupCompany } from '../../api/companies.api.js';
import AddressAutocomplete from '../../components/address/address-autocomplete.js';
import {
  applicantSaveError,
  useApplicants,
} from '../../hooks/use-applicants.js';
import {
  isValidCvrNumber,
  isValidPhoneNumber,
} from './applicant-validation.js';

type ApplicantType = 'business' | 'private';
type ApplicantField =
  | 'name'
  | 'email'
  | 'phoneNumber'
  | 'address'
  | 'cvrNumber';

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
  const isBusiness = applicantType === 'business';
  const title = isBusiness ? 'Opret erhvervsansøger' : 'Opret privatansøger';
  const selectedAddressRef = useRef<VerifiedAddress | null>(null);
  const [company, setCompany] = useState<CompanyDetails>();
  const [cvr, setCvr] = useState('');
  const [lookingUpCompany, setLookingUpCompany] = useState(false);
  const [addressVersion, setAddressVersion] = useState(0);
  const [contact, setContact] = useState({ name: '', phone: '', email: '' });
  const companyController = useRef<AbortController | null>(null);
  const navigate = useNavigate();
  const { createApplicant } = useApplicants();
  const [errors, setErrors] = useState<Partial<Record<ApplicantField, string>>>(
    {},
  );
  const [isSaving, setIsSaving] = useState(false);
  const [received, setReceived] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => () => companyController.current?.abort(), []);

  /**
   * Fetches and fills the company details for the current CVR number.
   * @param value - CVR number entered in the form.
   */
  async function confirmCvr(value: string): Promise<void> {
    companyController.current?.abort();
    companyController.current = null;
    setLookingUpCompany(false);
    const cvrNumber = value.trim();
    if (isSaving || !isValidCvrNumber(cvrNumber)) return;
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
        phone: result.phoneNumber,
        email: result.email,
      });
      selectedAddressRef.current = result.address;
      setAddressVersion((version) => version + 1);
      setErrors({});
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      setErrors((previous) => ({
        ...previous,
        cvrNumber:
          error instanceof Error && error.name === 'Error'
            ? error.message
            : 'CVR-nummeret kunne ikke bekræftes. Prøv igen.',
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
   */
  function clearError(field: ApplicantField): void {
    setErrors((previous) =>
      previous[field] ? { ...previous, [field]: undefined } : previous,
    );
  }

  /**
   * Validates the form and saves the applicant when all fields are valid.
   *
   * @param event - Submit event for the applicant form.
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
    const nextErrors: Partial<Record<ApplicantField, string>> = {};
    const nameInput = form.elements.namedItem('name');
    const emailInput = form.elements.namedItem('email');

    if (!name) {
      nextErrors.name = isBusiness
        ? 'Indtast virksomhedens navn.'
        : 'Indtast dit fulde navn.';
    } else if (
      nameInput instanceof HTMLInputElement &&
      !nameInput.validity.valid
    ) {
      nextErrors.name = isBusiness
        ? 'Indtast et gyldigt virksomhedsnavn, fx Eksempel A/S.'
        : 'Brug kun bogstaver og mellemrum i dit navn.';
    }
    if (!isValidPhoneNumber(phoneNumber)) {
      nextErrors.phoneNumber = 'Indtast et telefonnummer med præcis 8 cifre.';
    }
    if (
      !email ||
      (emailInput instanceof HTMLInputElement && !emailInput.validity.valid)
    )
      nextErrors.email =
        'Indtast en gyldig e-mailadresse, fx navn@eksempel.dk.';
    if (!selectedAddress) {
      nextErrors.address = 'Vælg en adresse med husnummer fra listen.';
    }
    if (isBusiness) {
      if (!isValidCvrNumber(cvrNumber)) {
        nextErrors.cvrNumber = 'Indtast et CVR-nummer med præcis 8 cifre.';
      } else if (company?.cvrNumber !== cvrNumber) {
        nextErrors.cvrNumber =
          errors.cvrNumber ??
          'CVR-nummeret skal bekræftes. Kontrollér nummeret, og prøv igen.';
      }
    }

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
        ...selectedAddress,
      });

      setReceived(true);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : applicantSaveError,
      );
    } finally {
      setIsSaving(false);
    }
  }

  if (received) {
    return (
      <Container className="applicant-form" component="main" maxWidth="md">
        <title>{title}</title>
        <Typography component="h1" sx={{ mt: 5, mb: 3 }} variant="h4">
          {title}
        </Typography>
        <Alert role="status" severity="info">
          Du er oprettet i systemet
        </Alert>
        <Button onClick={() => navigate('/')} sx={{ mt: 3 }} variant="outlined">
          Til forsiden
        </Button>
      </Container>
    );
  }

  return (
    <Container className="applicant-form" component="main" maxWidth="md">
      <title>{title}</title>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ mt: 5 }}>
        <Typography component="h1" sx={{ mb: 4 }} variant="h4">
          {title}
        </Typography>

        <TextField
          disabled
          fullWidth
          label="Ansøgertype"
          sx={{ mb: 3 }}
          value={isBusiness ? 'Erhverv' : 'Privat'}
        />

        <Box className="applicant-field-grid">
          <TextField
            autoComplete={isBusiness ? 'organization' : 'name'}
            error={Boolean(errors.name)}
            helperText={errors.name}
            id="applicant-name"
            label="Navn"
            name="name"
            onChange={(event) => {
              setContact({ ...contact, name: event.target.value });
              clearError('name');
            }}
            placeholder={isBusiness ? 'Virksomhedens navn' : 'Fulde navn'}
            required
            slotProps={{
              htmlInput: {
                pattern: isBusiness
                  ? /(?=.*[\p{L}0-9])[\p{L}\p{M}0-9 .,'’&\x28\x29\x2F\x2D]+/u
                      .source
                  : /(?:\p{L}\p{M}*)+(?: +(?:\p{L}\p{M}*)+)*/u.source,
                title: isBusiness
                  ? 'Fx Eksempel A/S.'
                  : 'Brug bogstaver og mellemrum mellem ord.',
              },
            }}
            value={contact.name}
          />

          <TextField
            autoComplete="tel-national"
            error={Boolean(errors.phoneNumber)}
            helperText={errors.phoneNumber}
            id="applicant-phone"
            label="Telefonnummer"
            name="phone"
            onChange={(event) => {
              setContact({ ...contact, phone: event.target.value });
              clearError('phoneNumber');
            }}
            placeholder="8 cifre"
            required
            slotProps={{
              htmlInput: {
                inputMode: 'numeric',
                pattern: '[0-9]{8}',
                maxLength: 8,
              },
            }}
            type="tel"
            value={contact.phone}
          />

          <TextField
            autoComplete="email"
            error={Boolean(errors.email)}
            helperText={errors.email}
            id="applicant-email"
            label="E-mail"
            name="email"
            onChange={(event) => {
              setContact({ ...contact, email: event.target.value });
              clearError('email');
            }}
            placeholder="E-mailadresse"
            required
            slotProps={{
              htmlInput: { pattern: /[^@]+@[^@+]+\.[^@+]+/.source },
            }}
            type="email"
            value={contact.email}
          />

          <AddressAutocomplete
            errorMessage={errors.address}
            initialAddress={company?.address ?? undefined}
            key={addressVersion}
            onChange={(selection) => {
              selectedAddressRef.current = selection;
              clearError('address');
            }}
          />
          {isBusiness && (
            <TextField
              error={Boolean(errors.cvrNumber)}
              helperText={
                lookingUpCompany ? 'Slår CVR-nummeret op…' : errors.cvrNumber
              }
              id="applicant-cvr"
              label="CVR-nummer"
              name="cvr"
              onChange={(event) => {
                const value = event.target.value;
                setCvr(value);
                clearError('cvrNumber');
                void confirmCvr(value);
              }}
              placeholder="8 cifre"
              required
              slotProps={{
                htmlInput: {
                  inputMode: 'numeric',
                  pattern: '[0-9]{8}',
                  maxLength: 8,
                },
              }}
              value={cvr}
            />
          )}
        </Box>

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
            onClick={() => navigate('/')}
            type="button"
            variant="outlined"
          >
            Annuller
          </Button>

          <Button
            disabled={isSaving || lookingUpCompany}
            type="submit"
            variant="contained"
          >
            {isSaving ? 'Gemmer...' : 'Gem ansøger'}
          </Button>
        </Box>
      </Box>
    </Container>
  );
}
