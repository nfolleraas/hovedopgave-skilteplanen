import { Box, Button, Typography } from '@mui/material';
import { useEffect, useState } from 'react';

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
 * Provides an inline calendar with single-date or range filtering and sorting.
 * @param props - The applied selection and change callback
 * @returns The date and sorting controls
 */
export default function DateFilters({
  value,
  onChange,
}: {
  value: DateSelection;
  onChange: (selection: DateSelection) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);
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
      ? `${new Date(`${value.start}T12:00:00`).toLocaleDateString('da-DK')} – ${new Date(`${value.end}T12:00:00`).toLocaleDateString('da-DK')}`
      : new Date(`${value.start}T12:00:00`).toLocaleDateString('da-DK')
    : 'Dato';
  return (
    <Box
      sx={{
        '& :focus-visible': { outline: '2px solid #1562ad', outlineOffset: 3 },
      }}
    >
      <Box
        component="label"
        htmlFor="date-toggle"
        sx={{ display: 'block', fontSize: 14, mb: '6px' }}
      >
        Dato og sortering
      </Box>
      <Button
        aria-controls="date-controls"
        aria-expanded={open}
        aria-label={`Dato og sortering: ${summary}`}
        fullWidth
        id="date-toggle"
        onClick={() => {
          setDraft(value);
          setOpen(!open);
        }}
        variant="outlined"
      >
        ▦ {summary} ⌄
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
              ? 'Vælg en slutdato for et interval, eller klik på startdatoen for at rydde valget.'
              : 'Vælg en dato. Vælg derefter en anden dato, hvis du ønsker et interval.'}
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
              aria-label="Forrige måned"
              component="button"
              onClick={() =>
                setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
              }
              type="button"
            >
              ‹
            </Box>
            <strong aria-live="polite">
              {month.toLocaleDateString('da-DK', {
                month: 'long',
                year: 'numeric',
              })}
            </strong>
            <Box
              aria-label="Næste måned"
              component="button"
              onClick={() =>
                setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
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
            {['Ma', 'Ti', 'On', 'To', 'Fr', 'Lø', 'Sø'].map((day) => (
              <span key={day}>{day}</span>
            ))}
            {['Ma', 'Ti', 'On', 'To', 'Fr', 'Lø']
              .slice(0, offset)
              .map((day) => (
                <span key={`blank-${day}`} />
              ))}
            {Array.from({ length: count }, (_, i) => {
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
                  aria-label={date.toLocaleDateString('da-DK', {
                    dateStyle: 'full',
                  })}
                  aria-pressed={endpoint || inRange}
                  component="button"
                  key={key}
                  onClick={() =>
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
            })}
          </Box>
          <Box
            component="fieldset"
            sx={{
              border: 0,
              py: '12px',
              px: 0,
              m: 0,
              '& label': { display: 'block', fontSize: 14, my: '6px' },
              '& input[type=radio]': { accentColor: '#1562ad', mr: 1 },
            }}
          >
            <Box component="legend" sx={{ fontSize: 14, fontWeight: 600 }}>
              Sortering
            </Box>
            {(['newest', 'oldest'] as const).map((order) => (
              <label key={order}>
                <input
                  checked={draft.order === order}
                  name="sort-order"
                  onChange={() => setDraft({ ...draft, order })}
                  type="radio"
                />
                {order === 'newest' ? 'Nyeste først' : 'Ældste først'}
              </label>
            ))}
          </Box>
          <Button
            fullWidth
            onClick={() => {
              const cleared = { ...draft, start: '', end: '' };
              setDraft(cleared);
              onChange(cleared);
            }}
          >
            Ryd datoer
          </Button>
          <Button
            fullWidth
            onClick={() => {
              onChange({ ...draft, end: draft.end || draft.start });
              setOpen(false);
            }}
            variant="contained"
          >
            Anvend
          </Button>
        </Box>
      )}
    </Box>
  );
}
