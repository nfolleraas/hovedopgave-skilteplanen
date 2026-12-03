import { Box, TextField } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { VerifiedAddress } from '../../api/addresses.api.js';
import { AddressSearch } from '../../components/ui/address-search/address-search.js';
import { applicantFieldGridStyles } from './applicant-styles.js';

export interface ApplicantContact {
  name: string;
  phoneNumber: string;
  email: string;
}

export type ApplicantField = keyof ApplicantContact | 'address' | 'cvrNumber';
export type ApplicantErrors = Partial<Record<ApplicantField, string>>;

interface ApplicantFieldsProps {
  isBusiness: boolean;
  contact: ApplicantContact;
  cvr: string;
  errors: ApplicantErrors;
  lookingUpCompany: boolean;
  initialAddress?: VerifiedAddress;
  addressVersion: number;
  onContactChange: (field: keyof ApplicantContact, value: string) => void;
  onAddressChange: (address: VerifiedAddress | null) => void;
  onCvrChange: (value: string) => void;
}

/**
 * Renders the contact, address, and optional CVR fields for registration.
 * @param props - Field values, validation messages, and change callbacks
 * @returns The applicant fields in their existing form layout
 */
export default function ApplicantFields({
  isBusiness,
  contact,
  cvr,
  errors,
  lookingUpCompany,
  initialAddress,
  addressVersion,
  onContactChange,
  onAddressChange,
  onCvrChange,
}: ApplicantFieldsProps): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        disabled
        fullWidth
        label={t('applicantRegistration.type')}
        sx={{ mb: 3 }}
        value={
          isBusiness
            ? t('applicantRegistration.business')
            : t('applicantRegistration.private')
        }
      />

      <Box sx={applicantFieldGridStyles}>
        <TextField
          autoComplete={isBusiness ? 'organization' : 'name'}
          error={Boolean(errors.name)}
          helperText={errors.name}
          id="applicant-name"
          label={t('applicantRegistration.name')}
          name="name"
          onChange={(event) => onContactChange('name', event.target.value)}
          placeholder={
            isBusiness
              ? t('applicantRegistration.businessName')
              : t('applicantRegistration.fullName')
          }
          required
          slotProps={{
            htmlInput: {
              // Source: apps/api/src/modules/applicants/rules/applicant-rules.ts.
              // HTML patterns use Unicode sets, so punctuation is escaped.
              pattern: isBusiness
                ? /(?=.*[\p{L}0-9])[\p{L}\p{M}0-9 .,'’&\x28\x29\x2F\x2D]+/u
                    .source
                : /(?:\p{L}\p{M}*)+(?: +(?:\p{L}\p{M}*)+)*/u.source,
              title: isBusiness
                ? t('applicantRegistration.businessNameHint')
                : t('applicantRegistration.privateNameHint'),
            },
          }}
          value={contact.name}
        />

        <TextField
          autoComplete="tel-national"
          error={Boolean(errors.phoneNumber)}
          helperText={errors.phoneNumber}
          id="applicant-phone"
          label={t('applicantRegistration.phoneNumber')}
          name="phone"
          onChange={(event) =>
            onContactChange('phoneNumber', event.target.value)
          }
          placeholder={t('applicantRegistration.eightDigits')}
          required
          slotProps={{
            htmlInput: {
              inputMode: 'numeric',
              pattern: '[0-9]{8}',
              maxLength: 8,
            },
          }}
          type="tel"
          value={contact.phoneNumber}
        />

        <TextField
          autoComplete="email"
          error={Boolean(errors.email)}
          helperText={errors.email}
          id="applicant-email"
          label={t('applicantRegistration.email')}
          name="email"
          onChange={(event) => onContactChange('email', event.target.value)}
          placeholder={t('applicantRegistration.emailPlaceholder')}
          required
          type="email"
          value={contact.email}
        />

        <AddressSearch
          error={errors.address}
          initialAddress={initialAddress}
          key={addressVersion}
          onChange={onAddressChange}
          variant="applicant"
        />
        {isBusiness && (
          <TextField
            error={Boolean(errors.cvrNumber)}
            helperText={
              lookingUpCompany
                ? t('applicantRegistration.cvrLookup')
                : errors.cvrNumber
            }
            id="applicant-cvr"
            label={t('applicantRegistration.cvrNumber')}
            name="cvr"
            onChange={(event) => onCvrChange(event.target.value)}
            placeholder={t('applicantRegistration.eightDigits')}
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
    </>
  );
}
