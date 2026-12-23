import {
  Box,
  FormHelperText,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { daDK, enUS } from '@mui/x-date-pickers/locales';
import dayjs from 'dayjs';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import 'dayjs/locale/da';
import 'dayjs/locale/en-gb';
import {
  Direction,
  RoadOwnership,
  RoadSection,
  RoadSide,
} from '../../../constants/domain-enums.js';
import type {
  AreaFormField,
  AreaFormValues,
} from '../../../types/area.types.js';
import {
  areaFieldLabelKeys,
  directionLabelKeys,
  roadOwnershipLabelKeys,
  roadSectionLabelKeys,
  roadSideLabelKeys,
} from '../area-labels.js';
import {
  type AreaFieldErrors,
  type AreaFieldSet,
  areaTextMaxLengths,
  calculateAreaInSquareMeters,
  formatErrors,
  formatSquareMeters,
} from '../area-validation.js';
import { labelAboveSlots } from '../form-field-helpers.js';

/** The description box grows with its text up to this height. */
const descriptionMaxHeight = '100px';
/** MUI's vertical padding inside an outlined input. */
const outlinedInputPadding = '16.5px';
/** Height of a single-line outlined input: one 16px line + padding. */
const singleLineInputHeight = `calc(16px * 1.4375 + 2 * ${outlinedInputPadding})`;
/** Label above a field: 14px text, 1.4375em line height, 6px margin. */
const labelAboveHeight = 'calc(14px * 1.4375 + 6px)';

/** Fields that show how many characters are left while typing. */
const countedFields: ReadonlySet<AreaFormField> = new Set([
  'alternativeDescription',
  'roadSectionDescription',
]);

/**
 * Removes every character that is not a digit. Postal codes are digits
 * only, so other characters are not typed in.
 * @param value - The typed text
 * @returns The text with only digits
 */
function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

interface AreaFormProps {
  idPrefix: string;
  menuContainer?: () => HTMLElement | null;
  houseNumberErrors?: { houseNumberFrom?: string; houseNumberTo?: string };
  values: AreaFormValues;
  /** All current errors in the form. */
  errors: AreaFieldErrors;
  /**
   * True after the user tried to save: every error is shown. Before that,
   * only format errors in fields the user has left are shown.
   */
  showAllErrors: boolean;
  fieldSet: AreaFieldSet;
  /** Road name and postal code can only be changed for manual roads. */
  roadEditable: boolean;
  disabled: boolean;
  onChange: (field: AreaFormField, value: string) => void;
}

/**
 * Form with the location, size and permit dates of an area. Format errors are shown when
 * a field is left; missing values only after the user tries to save.
 * @param props - The form values, errors, used fields and change handler
 * @returns The rendered form
 */
export function AreaForm({
  idPrefix,
  menuContainer,
  houseNumberErrors,
  values,
  errors,
  showAllErrors,
  fieldSet,
  roadEditable,
  disabled,
  onChange,
}: AreaFormProps) {
  const { t, i18n } = useTranslation();
  const danish = i18n.resolvedLanguage === 'da';
  // Fields the user has left. Their format errors are shown while typing on.
  const [touched, setTouched] = useState<ReadonlySet<AreaFormField>>(
    () => new Set(),
  );
  const area = calculateAreaInSquareMeters(
    values.lengthInMeters,
    values.widthInMeters,
  );

  /**
   * Picks the error to show now. Format errors show once the field has been
   * left, missing fields only after a save attempt.
   * @param field - The form field
   * @returns The error code to show, or undefined
   */
  function visibleError(field: AreaFormField) {
    const error = errors[field];
    if (!error) return undefined;
    if (showAllErrors) return error;
    return touched.has(field) && formatErrors.includes(error)
      ? error
      : undefined;
  }

  /**
   * Returns permit-specific house number feedback after submission.
   * @param field - The field being rendered
   * @returns The translated error when present
   */
  function permitError(field: AreaFormField) {
    if (
      showAllErrors &&
      (field === 'houseNumberFrom' || field === 'houseNumberTo')
    ) {
      return houseNumberErrors?.[field];
    }
  }

  /**
   * Builds the text below a field: its error and, for long text fields, a
   * character count.
   * @param field - The form field
   * @returns The helper text, or undefined when there is none
   */
  function helperText(field: AreaFormField): ReactNode {
    const message = permitError(field);
    if (message) return message;
    const error = visibleError(field);
    if (error === 'dateOrder') return t('permit.errors.dateOrder');
    const errorText = error ? t(`areas.errors.${error}`) : undefined;
    if (!countedFields.has(field)) return errorText;

    const max = areaTextMaxLengths[field as keyof typeof areaTextMaxLengths];
    return (
      <Box
        component="span"
        sx={{ display: 'flex', gap: 1, justifyContent: 'space-between' }}
      >
        <span>{errorText}</span>
        <Box component="span" sx={{ flexShrink: 0 }}>
          {t('areas.characterCount', { length: values[field]?.length, max })}
        </Box>
      </Box>
    );
  }

  /**
   * Builds the shared TextField props for a form field. MUI links the label
   * and helperText to the input, so the label stays accessible even though it
   * is shown above the field.
   * @param field - The form field
   * @param required - Whether the field is marked as required
   * @param htmlInput - Extra attributes for the input element
   * @returns The props to spread on a TextField
   */
  function fieldProps(
    field: AreaFormField,
    required = false,
    htmlInput?: Record<string, unknown>,
  ) {
    const id = `${idPrefix}-${field}`;
    const maxLength =
      areaTextMaxLengths[field as keyof typeof areaTextMaxLengths];
    return {
      id,
      label: t(areaFieldLabelKeys[field]),
      value: values[field],
      onChange: (event: { target: { value: string } }) =>
        onChange(
          field,
          field === 'postalCode'
            ? digitsOnly(event.target.value)
            : event.target.value,
        ),
      onBlur: () =>
        setTouched((current) =>
          current.has(field) ? current : new Set(current).add(field),
        ),
      error: Boolean(visibleError(field) || permitError(field)),
      helperText: helperText(field),
      required,
      disabled,
      fullWidth: true,
      slotProps: {
        ...labelAboveSlots,
        select: { MenuProps: { container: menuContainer } },
        htmlInput: { maxLength, ...htmlInput },
      },
    };
  }

  /**
   * Builds the menu items of a select from an enum.
   * @param enumValues - The enum whose values become options
   * @param labelKeys - The translation key of each value
   * @returns One menu item per value
   */
  function options<T extends string>(
    enumValues: Record<string, T>,
    labelKeys: Record<T, string>,
  ): ReactNode[] {
    return Object.values(enumValues).map((value) => (
      <MenuItem key={value} value={value}>
        {t(labelKeys[value])}
      </MenuItem>
    ));
  }

  const decimalInput = { inputMode: 'decimal' };

  // The hint below the house number fields is read with each of them. This
  // replaces MUI's own aria-describedby, so the helper text (error or
  // character count) is added too.
  const hintId = `${idPrefix}-house-number-hint`;
  /**
   * Builds the props of a house number field, described by the shared hint.
   * @param field - The house number field
   * @returns The props to spread on a TextField
   */
  function withHint(field: AreaFormField) {
    const hasHelperText =
      visibleError(field) || permitError(field) || countedFields.has(field);
    const describedBy = hasHelperText
      ? `${idPrefix}-${field}-helper-text ${hintId}`
      : hintId;
    return fieldProps(field, false, { 'aria-describedby': describedBy });
  }

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {roadEditable && (
        <Row columns={3}>
          <TextField {...fieldProps('roadName', true)} />
          <TextField
            {...fieldProps('postalCode', true, {
              inputMode: 'numeric',
              maxLength: 4,
              pattern: '[0-9]*',
            })}
          />
          {values.city !== undefined && (
            <TextField {...fieldProps('city', true)} />
          )}
        </Row>
      )}

      {/* Top-aligned, so a taller description box does not move the other
          fields or the "eller" text. The description gets the same width as
          both house number fields together. */}
      <Box
        sx={{
          alignItems: 'start',
          display: 'grid',
          gap: 2,
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'minmax(0, 2fr) auto minmax(0, 2fr)',
          },
        }}
      >
        <Box>
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            }}
          >
            <TextField {...withHint('houseNumberFrom')} />
            <TextField {...withHint('houseNumberTo')} />
          </Box>
          {/* Styled as helper text, so it lines up with the character count
              below the description and sits right under the fields it
              explains. */}
          <FormHelperText id={hintId}>
            {t('areas.houseNumberOrDescriptionHint')}
          </FormHelperText>
        </Box>
        <Typography
          color="text.secondary"
          sx={{
            alignItems: 'center',
            display: 'flex',
            // Next to the fields, centred on a single-line input box.
            height: { sm: singleLineInputHeight },
            mt: { sm: labelAboveHeight },
          }}
          variant="body2"
        >
          {t('areas.or')}
        </Typography>
        <TextField
          {...withHint('alternativeDescription')}
          minRows={1}
          multiline
          sx={{
            '& textarea': {
              maxHeight: `calc(${descriptionMaxHeight} - 2 * ${outlinedInputPadding})`,
              // MUI sets overflow inline while it resizes the box.
              overflowY: 'auto !important',
            },
          }}
        />
      </Box>

      <LocalizationProvider
        adapterLocale={danish ? 'da' : 'en-gb'}
        dateAdapter={AdapterDayjs}
        localeText={
          (danish ? daDK : enUS).components.MuiLocalizationProvider.defaultProps
            .localeText
        }
      >
        <Row>
          {(['startDate', 'endDate'] as const).map((field) => {
            const { id, label, value, onBlur, error, helperText } = fieldProps(
              field,
              true,
            );
            return (
              <DatePicker
                disabled={disabled}
                key={field}
                label={label}
                minDate={
                  field === 'endDate' && values.startDate
                    ? dayjs(values.startDate)
                    : undefined
                }
                onChange={(date) =>
                  onChange(
                    field,
                    date?.isValid() ? date.format('YYYY-MM-DD') : '',
                  )
                }
                slotProps={{
                  popper: { container: menuContainer },
                  dialog: { container: menuContainer },
                  textField: {
                    id,
                    onBlur,
                    error,
                    helperText,
                    required: true,
                    fullWidth: true,
                    slotProps: labelAboveSlots,
                  },
                }}
                value={value ? dayjs(value) : null}
              />
            );
          })}
        </Row>
      </LocalizationProvider>

      <Row>
        <TextField {...fieldProps('roadOwnership', true)} select>
          {options(RoadOwnership, roadOwnershipLabelKeys)}
        </TextField>
        <TextField {...fieldProps('roadSection', true)} select>
          {options(RoadSection, roadSectionLabelKeys)}
        </TextField>
        <TextField {...fieldProps('roadSide', true)} select>
          {options(RoadSide, roadSideLabelKeys)}
        </TextField>
        {fieldSet.direction && (
          <TextField {...fieldProps('direction', true)} select>
            {options(Direction, directionLabelKeys)}
          </TextField>
        )}
      </Row>

      {values.roadSection === RoadSection.Other && (
        <TextField {...fieldProps('roadSectionDescription', true)} />
      )}

      <Row>
        <TextField {...fieldProps('lengthInMeters', true, decimalInput)} />
        <TextField {...fieldProps('widthInMeters', true, decimalInput)} />
        {fieldSet.depth && (
          <TextField {...fieldProps('depthInMeters', true, decimalInput)} />
        )}
        <TextField
          fullWidth
          helperText={t('areas.areaCalculated')}
          id={`${idPrefix}-area`}
          label={t('areas.fields.areaInSquareMeters')}
          slotProps={{
            ...labelAboveSlots,
            htmlInput: { readOnly: true },
          }}
          sx={{
            '& .MuiOutlinedInput-root': { backgroundColor: '#F5F5F5' },
          }}
          value={area === undefined ? '' : formatSquareMeters(area)}
        />
      </Row>
    </Box>
  );
}

/**
 * Places fields side by side from the `sm` breakpoint. With `columns`, the
 * width of a column stays the same when some of the fields are hidden.
 * @param props - The fields and the optional number of columns
 * @returns The rendered row
 */
function Row({ children, columns }: { children: ReactNode; columns?: number }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        gridTemplateColumns: {
          xs: '1fr',
          sm: columns
            ? `repeat(${columns}, minmax(0, 1fr))`
            : 'repeat(auto-fit, minmax(0, 1fr))',
        },
      }}
    >
      {children}
    </Box>
  );
}
