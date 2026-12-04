import { Box, Button, List, ListItem, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContactPersonEntry } from '../../../../features/contact-persons/contact-person-edit-state.js';
import { formatPhoneNumber } from '../../../../features/contact-persons/contact-person-labels.js';
import { contactListIds } from './contact-step-ids.js';

interface ContactListProps {
  actorId: string;
  actorName: string;
  /** The actor's saved contact persons. */
  entries: ContactPersonEntry[];
  /** The contact person shown in the form, if any. */
  activeKey: string | null;
  canEdit: boolean;
  /** True while the form has unsaved changes. */
  addDisabled: boolean;
  /** The open form, when it belongs to this actor. */
  form: ReactNode;
  onAdd: (actorId: string) => void;
  onEdit: (entry: ContactPersonEntry) => void;
  onDelete: (entry: ContactPersonEntry) => void;
}

/** The contact persons of one actor, the open form and the add button. */
export function ContactList({
  actorId,
  actorName,
  entries,
  activeKey,
  canEdit,
  addDisabled,
  form,
  onAdd,
  onEdit,
  onDelete,
}: ContactListProps) {
  const { t } = useTranslation();

  return (
    <>
      {entries.length === 0 ? (
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          {t('actors.noContacts')}
        </Typography>
      ) : (
        <List disablePadding sx={{ display: 'grid', gap: 1.5, mb: 2 }}>
          {entries.map((entry) => (
            <ListItem disablePadding key={entry.key}>
              <ContactCard
                canEdit={canEdit}
                entry={entry}
                isActive={entry.key === activeKey}
                onDelete={() => onDelete(entry)}
                onEdit={() => onEdit(entry)}
              />
            </ListItem>
          ))}
        </List>
      )}

      {form && <Box sx={{ mb: 2 }}>{form}</Box>}

      {canEdit && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            aria-label={t('contacts.addContactFor', { name: actorName })}
            disabled={addDisabled}
            id={contactListIds.add(actorId)}
            onClick={() => onAdd(actorId)}
            sx={{ minHeight: 44 }}
            variant="contained"
          >
            {t('contacts.addContact')}
          </Button>
        </Box>
      )}
    </>
  );
}

interface ContactCardProps {
  entry: ContactPersonEntry;
  isActive: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

/** One saved contact person with buttons to edit or delete it. */
function ContactCard({
  entry,
  isActive,
  canEdit,
  onEdit,
  onDelete,
}: ContactCardProps) {
  const { t } = useTranslation();
  const { saved } = entry;
  if (!saved) return null;

  return (
    <Box
      sx={{
        bgcolor: 'background.supporting',
        border: '2px solid',
        borderColor: isActive ? 'primary.main' : 'transparent',
        borderRadius: 1,
        display: 'flex',
        flexWrap: 'wrap',
        gap: 2,
        justifyContent: 'space-between',
        p: 2,
        width: '100%',
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
          {saved.name}
        </Typography>
        <Typography>
          {t('contacts.phoneLine', {
            phone: formatPhoneNumber(saved.phoneNumber),
          })}
        </Typography>
        <Typography sx={{ overflowWrap: 'anywhere' }}>
          {t('contacts.emailLine', { email: saved.email })}
        </Typography>
        {isActive && (
          <Typography color="primary" sx={{ mt: 0.5 }} variant="body2">
            {t('contacts.openInForm')}
          </Typography>
        )}
      </Box>

      {canEdit && (
        <Box
          sx={{
            alignItems: 'flex-start',
            display: 'flex',
            flexShrink: 0,
            gap: 1,
          }}
        >
          {/* Hidden while the form is open. */}
          {!isActive && (
            <Button
              aria-label={t('contacts.editContactFor', { name: saved.name })}
              id={contactListIds.edit(entry.key)}
              onClick={onEdit}
              sx={{ minHeight: 44 }}
              variant="outlined"
            >
              {t('contacts.edit')}
            </Button>
          )}
          <Button
            aria-label={t('contacts.deleteContactFor', { name: saved.name })}
            color="error"
            id={contactListIds.delete(entry.key)}
            onClick={onDelete}
            sx={{ minHeight: 44 }}
            variant="outlined"
          >
            {t('contacts.delete')}
          </Button>
        </Box>
      )}
    </Box>
  );
}
