import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import { Box, Button, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface DateSelection {
  start: string;
  end: string;
  order: 'newest' | 'oldest';
}

/**
 * Formats a local calendar day without UTC conversion.
 * @param date - The calendar date
 * @returns The ISO calendar day
 */
function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Provides an inline calendar with single-date or range filtering.
 * @param props - The applied selection and change callback
 * @returns The date filter controls
 */
export default function DateFilters({
  value,
  onChange,
}: {
  value: DateSelection;
  onChange: (selection: DateSelection) => void;
}): ReactElement {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const weekdays = [
    t('applicationLookup.calendar.monday'),
    t('applicationLookup.calendar.tuesday'),
    t('applicationLookup.calendar.wednesday'),
    t('applicationLookup.calendar.thursday'),
    t('applicationLookup.calendar.friday'),
    t('applicationLookup.calendar.saturday'),
    t('applicationLookup.calendar.sunday'),
  ];
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(
    /**
     * Synchronizes the pending date selection with the applied filter.
     * @returns Nothing
     */
    () => {
      setDraft(value);
    },
    [value],
  );
  const [month, setMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const offset =
    (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const count = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const summary = value.start
    ? value.end && value.end !== value.start
      ? `${new Date(`${value.start}T12:00:00`).toLocaleDateString(language)} – ${new Date(`${value.end}T12:00:00`).toLocaleDateString(language)}`
      : new Date(`${value.start}T12:00:00`).toLocaleDateString(language)
    : t('applicationReview.filters.dateOrder');
  return (
    <Box
      sx={{
        '& :focus-visible': { outline: '2px solid #1562ad', outlineOffset: 3 },
      }}
    >
      <Button
        aria-controls="date-controls"
        aria-expanded={open}
        aria-label={t('applicationLookup.calendar.filter', { summary })}
        fullWidth
        onClick={
          /**
           * Toggles the calendar and restores the applied dates when it opens.
           * @returns Nothing
           */
          () => {
            setDraft(value);
            setOpen(!open);
          }
        }
        sx={{ gap: 1, justifyContent: 'space-between', textAlign: 'left' }}
        variant="outlined"
      >
        {summary}
        <ArrowDropDownIcon
          fontSize="small"
          sx={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none' }}
        />
      </Button>
      {open && (
        <Box
          id="date-controls"
          sx={{
            pt: '12px',
            '& button:not(.MuiButton-root)': {
              bgcolor: 'transparent',
              border: 0,
              borderRadius: '4px',
              minHeight: 28,
              color: '#212121',
              cursor: 'pointer',
            },
          }}
        >
          <Typography aria-live="polite" sx={{ fontSize: 14, mb: 1 }}>
            {draft.start
              ? t('applicationLookup.calendar.selectEnd')
              : t('applicationLookup.calendar.selectStart')}
          </Typography>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13,
              '& button': { minWidth: 28 },
            }}
          >
            <Box
              aria-label={t('applicationLookup.calendar.previous')}
              component="button"
              onClick={
                /**
                 * Moves the calendar back one month.
                 * @returns Nothing
                 */
                () =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() - 1, 1),
                  )
              }
              type="button"
            >
              ‹
            </Box>
            <strong aria-live="polite">
              {month.toLocaleDateString(language, {
                month: 'long',
                year: 'numeric',
              })}
            </strong>
            <Box
              aria-label={t('applicationLookup.calendar.next')}
              component="button"
              onClick={
                /**
                 * Moves the calendar forward one month.
                 * @returns Nothing
                 */
                () =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() + 1, 1),
                  )
              }
              type="button"
            >
              ›
            </Box>
          </Box>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: '2px',
              textAlign: 'center',
              fontSize: 12,
              my: '12px',
              '& span': { py: '4px', color: '#616161' },
            }}
          >
            {weekdays.map(
              /**
               * Renders a weekday abbreviation above the calendar grid.
               * @param day - The weekday abbreviation
               * @returns The weekday heading
               */
              (day) => (
                <span key={day}>{day}</span>
              ),
            )}
            {weekdays.slice(0, offset).map(
              /**
               * Fills the space before the first day of the month.
               * @param day - The weekday slot used to identify the spacer
               * @returns The calendar spacer
               */
              (day) => (
                <span key={`blank-${day}`} />
              ),
            )}
            {Array.from(
              { length: count } /**
               * Renders a selectable date and its range state.
               * @param _ - The unused array element
               * @param i - The zero-based day index
               * @returns The calendar day button
               */,
              (_, i) => {
                const date = new Date(
                  month.getFullYear(),
                  month.getMonth(),
                  i + 1,
                );
                const key = dayKey(date);
                const endpoint = key === draft.start || key === draft.end;
                const inRange = key > draft.start && key < draft.end;
                return (
                  <Box
                    aria-label={date.toLocaleDateString(language, {
                      dateStyle: 'full',
                    })}
                    aria-pressed={endpoint || inRange}
                    component="button"
                    key={key}
                    onClick={
                      /**
                       * Sets, extends, or clears the pending date range.
                       * @returns Nothing
                       */
                      () =>
                        setDraft(
                          key === draft.start
                            ? { ...draft, start: '', end: '' }
                            : !draft.start
                              ? { ...draft, start: key, end: '' }
                              : key < draft.start
                                ? { ...draft, start: key, end: draft.start }
                                : { ...draft, end: key },
                        )
                    }
                    sx={{
                      '&&&': {
                        bgcolor: endpoint
                          ? '#1562ad'
                          : inRange
                            ? '#e5f1ff'
                            : 'transparent',
                        color: endpoint ? '#fff' : '#212121',
                        fontWeight: endpoint ? 700 : 400,
                        textDecoration: endpoint ? 'underline' : 'none',
                        boxShadow: inRange ? 'inset 0 -2px #1562ad' : 'none',
                      },
                    }}
                    type="button"
                  >
                    {i + 1}
                  </Box>
                );
              },
            )}
          </Box>
          <Button
            fullWidth
            onClick={
              /**
               * Clears the date range without changing the sort order.
               * @returns Nothing
               */
              () => {
                const cleared = { ...draft, start: '', end: '' };
                setDraft(cleared);
                onChange(cleared);
              }
            }
            variant="outlined"
          >
            {t('applicationLookup.calendar.clear')}
          </Button>
          <Button
            fullWidth
            onClick={
              /**
               * Applies the selected day or range and closes the calendar.
               * @returns Nothing
               */
              () => {
                onChange({ ...draft, end: draft.end || draft.start });
                setOpen(false);
              }
            }
            variant="contained"
          >
            {t('applicationLookup.calendar.apply')}
          </Button>
        </Box>
      )}
    </Box>
  );
}
