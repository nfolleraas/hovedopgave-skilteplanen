import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import type { ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteActor as deleteActorRequest } from '../../api/actors.api.js';
import { DeleteConfirmationDialog } from '../../components/ui/dialogs/delete-confirmation-dialog.js';
import { reportError } from '../../lib/report-error.js';
import type { SavedActor } from './actor.types.js';
import type { ActorsPageContext } from './actors-page.context.js';

/**
 * Handles actors page.
 * @param props - The component properties
 * @returns The operation result
 */
export default function ActorsPage({
  context,
  onCreate,
  onEdit,
}: {
  context: ActorsPageContext;
  onCreate: () => void;
  onEdit: (actor: SavedActor) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { actors, setActors, isLoading, loadFailed, retry } = context;
  const [expandedActors, setExpandedActors] = useState<Set<string>>(new Set());
  const [actorToDelete, setActorToDelete] = useState<SavedActor | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [deleteDialogExited, setDeleteDialogExited] = useState(true);
  const createButton = useRef<HTMLButtonElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
  const restoreFocusAfterDelete = useRef(false);
  const isDeleteOpen = actorToDelete !== null;

  /**
   * Expands or collapses the selected actor details.
   * @param uuid - uuid
   * @returns Nothing after completing the operation
   */
  function toggleActor(uuid: string): void {
    setExpandedActors((current) => {
      const next = new Set(current);
      if (next.has(uuid)) next.delete(uuid);
      else next.add(uuid);
      return next;
    });
  }

  useEffect(() => {
    if (
      restoreFocusAfterDelete.current &&
      deleteDialogExited &&
      !isDeleteOpen &&
      !isLoading
    ) {
      (loadFailed ? retryButton.current : createButton.current)?.focus();
      restoreFocusAfterDelete.current = false;
    }
  }, [deleteDialogExited, isDeleteOpen, isLoading, loadFailed]);

  /**
   * Selects an actor for deletion confirmation.
   * @param actor - actor
   * @returns Nothing after completing the operation
   */
  function openDeleteDialog(actor: SavedActor): void {
    setDeleteDialogExited(false);
    setDeleteFailed(false);
    setActorToDelete(actor);
  }

  /**
   * Dismisses deletion confirmation when no deletion is running.
   * @returns Nothing after completing the operation
   */
  function closeDeleteDialog(): void {
    if (isDeleting) return;
    setActorToDelete(null);
    setDeleteFailed(false);
  }

  /**
   * Removes the selected actor using the current persistence strategy.
   * @returns The operation result
   */
  async function deleteActor(): Promise<void> {
    if (!actorToDelete || isDeleting) return;
    setIsDeleting(true);
    setDeleteFailed(false);
    try {
      await (context.deleteActor ?? deleteActorRequest)(actorToDelete.uuid);
      setStatusMessage(t('actors.deleted', { name: actorToDelete.name }));
      restoreFocusAfterDelete.current = true;
      setActors((current) =>
        current.filter((actor) => actor.uuid !== actorToDelete.uuid),
      );
      setActorToDelete(null);
    } catch (error: unknown) {
      reportError('Deleting actor failed', error);
      setDeleteFailed(true);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <Typography className="visually-hidden" role="status">
        {statusMessage}
      </Typography>
      <Paper
        component="section"
        elevation={0}
        sx={{
          border: 1,
          borderColor: 'divider',
          borderRadius: 3,
          boxShadow: 2,
          overflow: 'hidden',
        }}
      >
        {isLoading ? (
          <Stack role="status" spacing={1} sx={{ alignItems: 'center', p: 4 }}>
            <CircularProgress size={28} />
            <Typography color="text.secondary">
              {t('actors.loading')}
            </Typography>
          </Stack>
        ) : loadFailed ? (
          <Alert
            action={
              <Button color="inherit" onClick={retry} ref={retryButton}>
                {t('actors.retry')}
              </Button>
            }
            severity="error"
            sx={{ m: 2 }}
          >
            {t('actors.errors.load')}
          </Alert>
        ) : actors.length === 0 ? (
          <Typography
            color="text.secondary"
            sx={{ px: 3, py: 4, textAlign: 'center' }}
          >
            {t('actors.empty')}
          </Typography>
        ) : (
          <Stack divider={<Divider flexItem />}>
            {actors.map((actor) => (
              <Box key={actor.uuid}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={2}
                  sx={{
                    alignItems: { xs: 'stretch', sm: 'center' },
                    minHeight: 64,
                    px: 2.5,
                    py: 1,
                  }}
                >
                  <Button
                    aria-controls={`actor-details-${actor.uuid}`}
                    aria-expanded={expandedActors.has(actor.uuid)}
                    endIcon={
                      <ExpandMoreIcon
                        sx={{
                          transform: expandedActors.has(actor.uuid)
                            ? 'rotate(180deg)'
                            : 'none',
                        }}
                      />
                    }
                    onClick={() => toggleActor(actor.uuid)}
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 44,
                      justifyContent: 'space-between',
                      textAlign: 'left',
                      textTransform: 'none',
                      overflowWrap: 'anywhere',
                      fontWeight: 600,
                    }}
                  >
                    {actor.name}
                  </Button>
                  <Button
                    aria-label={t('actors.updateLabel', { name: actor.name })}
                    onClick={() => onEdit(actor)}
                    sx={{
                      flexShrink: 0,
                      minWidth: 44,
                      minHeight: 44,
                    }}
                    variant="outlined"
                  >
                    {t('actors.update')}
                  </Button>
                  <Button
                    aria-label={t('actors.deleteLabel', { name: actor.name })}
                    color="error"
                    onClick={() => openDeleteDialog(actor)}
                    sx={{
                      flexShrink: 0,
                      minWidth: 44,
                      minHeight: 44,
                    }}
                    variant="outlined"
                  >
                    {t('actors.delete')}
                  </Button>
                </Stack>
                <Box
                  hidden={!expandedActors.has(actor.uuid)}
                  id={`actor-details-${actor.uuid}`}
                  sx={{ bgcolor: 'background.supporting', px: 3.5, py: 2 }}
                >
                  <Box
                    component="dl"
                    sx={{
                      m: 0,
                      display: 'grid',
                      gridTemplateColumns: {
                        xs: 'minmax(0, 1fr)',
                        sm: 'repeat(2, minmax(0, 1fr))',
                      },
                      gap: 2,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {[
                      [t('actors.role'), t(`actors.roles.${actor.role}`)],
                      [t('actors.phoneNumber'), actor.phoneNumber],
                      [t('actors.email'), actor.email],
                      [
                        t('actors.address'),
                        `${actor.address.street} ${actor.address.houseNumber}, ${actor.address.postalCode} ${actor.address.city}`,
                      ],
                      [t('actors.cvrNumber'), actor.cvrNumber],
                      [t('actors.department'), actor.department],
                    ].map(([label, value]) =>
                      value ? (
                        <Box key={label}>
                          <Typography
                            color="text.secondary"
                            component="dt"
                            variant="body2"
                          >
                            {label}
                          </Typography>
                          <Typography component="dd" sx={{ m: 0 }}>
                            {value}
                          </Typography>
                        </Box>
                      ) : null,
                    )}
                  </Box>
                  <Paper
                    aria-labelledby={`actor-contacts-${actor.uuid}`}
                    component="section"
                    elevation={0}
                    sx={{
                      mt: 3,
                      p: 2,
                      border: 1,
                      borderColor: 'divider',
                      borderRadius: 2,
                      boxShadow: 1,
                    }}
                  >
                    <Typography
                      component="h3"
                      id={`actor-contacts-${actor.uuid}`}
                      sx={{ fontWeight: 600, mb: 2 }}
                      variant="h6"
                    >
                      {t('actors.contacts')}
                    </Typography>
                    <Stack spacing={2}>
                      {actor.contactPersons.length === 0 ? (
                        <Typography color="text.secondary">
                          {t('actors.noContacts')}
                        </Typography>
                      ) : (
                        actor.contactPersons.map((contact) => (
                          <Box
                            key={contact.uuid}
                            sx={{
                              bgcolor: 'background.supporting',
                              borderRadius: 1,
                              p: 2,
                              overflowWrap: 'anywhere',
                            }}
                          >
                            <Typography component="h4" sx={{ fontWeight: 600 }}>
                              {contact.name}
                            </Typography>
                            <Typography>
                              {t('actors.contactPhone', {
                                phoneNumber: contact.phoneNumber,
                              })}
                            </Typography>
                            <Typography>
                              {t('actors.contactEmail', {
                                email: contact.email,
                              })}
                            </Typography>
                          </Box>
                        ))
                      )}
                      {/* PLACEHOLDER: Wire contact creation in the contact-person branch. */}
                      <Button
                        aria-disabled="true"
                        aria-label={t('actors.createContactLabel', {
                          name: actor.name,
                        })}
                        color="primary"
                        sx={{
                          alignSelf: { xs: 'stretch', sm: 'flex-end' },
                          minHeight: 44,
                        }}
                        title={t('actors.createContactHint')}
                        type="button"
                        variant="contained"
                      >
                        {t('actors.createContact')}
                      </Button>
                    </Stack>
                  </Paper>
                </Box>
              </Box>
            ))}
          </Stack>
        )}

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{
            alignItems: { xs: 'stretch', sm: 'center' },
            bgcolor: 'grey.100',
            justifyContent: 'flex-end',
            px: 2.5,
            py: 2,
          }}
        >
          <Button
            disabled={isLoading || loadFailed}
            onClick={onCreate}
            ref={createButton}
            sx={{ borderRadius: 1, px: 2.5 }}
            variant="contained"
          >
            {t('actors.create')}
          </Button>
        </Stack>
      </Paper>
      <DeleteConfirmationDialog
        description={t('actors.deleteDescription', {
          name: actorToDelete?.name ?? '',
        })}
        error={deleteFailed ? t('actors.errors.delete') : undefined}
        isDeleting={isDeleting}
        name={actorToDelete?.name ?? ''}
        onClose={closeDeleteDialog}
        onConfirm={deleteActor}
        onExited={() => setDeleteDialogExited(true)}
        open={isDeleteOpen}
      />
    </>
  );
}
