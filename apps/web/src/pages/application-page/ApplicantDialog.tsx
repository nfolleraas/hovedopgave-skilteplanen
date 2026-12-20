import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type ApplicantChoice,
  createRoadPermitDraft,
  listDraftApplicants,
} from '../../api/roadPermit.api';

interface ApplicantDialogProps {
  onClose: () => void;
  onCreated: (caseNumber: string) => void;
}

/**
 * Lets an administrator choose the applicant who will own the new draft.
 * @param props - Callbacks for cancellation and successful creation.
 * @returns The applicant selection dialog.
 */
export default function ApplicantDialog({
  onClose,
  onCreated,
}: ApplicantDialogProps) {
  const { t } = useTranslation();
  const [choices, setChoices] = useState<ApplicantChoice[]>();
  const [selected, setSelected] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    /**
     * Loads applicant choices while the dialog is open.
     * @returns A promise resolving after the request finishes.
     */
    async function loadApplicants(): Promise<void> {
      try {
        const items = await listDraftApplicants();
        if (active) setChoices(items);
      } catch {
        if (active) setError('application.picker.loadError');
      }
    }

    void loadApplicants();
    return () => {
      active = false;
    };
  }, []);

  /**
   * Creates the draft only after the administrator confirms the selection.
   * @returns A promise resolving after the creation request completes.
   */
  async function confirm(): Promise<void> {
    if (!selected || saving) return;
    setSaving(true);
    setError('');
    try {
      const { caseNumber } = await createRoadPermitDraft(selected);
      onCreated(caseNumber);
    } catch {
      setError('application.createDraftError');
      setSaving(false);
    }
  }

  return (
    <Dialog
      aria-labelledby="applicant-title"
      fullWidth
      maxWidth="sm"
      onClose={saving ? undefined : onClose}
      open
    >
      <DialogTitle id="applicant-title">
        {t('application.picker.title')}
      </DialogTitle>
      <DialogContent dividers>
        <Typography role="status">
          {!choices && !error && t('application.picker.loading')}
          {choices?.length === 0 && t('application.picker.empty')}
        </Typography>
        <RadioGroup
          aria-labelledby="applicant-title"
          onChange={(_, value) => setSelected(value)}
          value={selected}
        >
          {choices?.map(({ uuid, name, email }) => (
            <FormControlLabel
              control={<Radio />}
              disabled={saving}
              key={uuid}
              label={`${name} (${email})`}
              sx={{ minHeight: 48, overflowWrap: 'anywhere' }}
              value={uuid}
            />
          ))}
        </RadioGroup>
        {error && (
          <Typography color="error.dark" role="alert">
            {t(error)}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>
          {t('application.picker.cancel')}
        </Button>
        <Button
          disabled={!selected || saving}
          onClick={confirm}
          variant="contained"
        >
          {t(
            saving ? 'application.creatingDraft' : 'application.picker.confirm',
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
