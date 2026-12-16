import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type CaseNotification,
  loadNotifications,
  markRead,
} from '../../api/notifications.api.js';
import CaseWorkerLayout from '../../components/layout/app-shell/case-worker-layout.js';

/**
 * Displays the assigned cases with the newest activity first.
 * @param props - The selected municipality
 * @returns The notification list and the selected case details
 */
function Notifications({
  municipalityId,
}: {
  municipalityId: number;
}): ReactElement {
  const { t, i18n } = useTranslation('translation', {
    keyPrefix: 'caseworker.dashboard',
  });
  const [items, setItems] = useState<CaseNotification[]>();
  const [selected, setSelected] = useState<CaseNotification>();
  const [failed, setFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  useEffect(
    /**
     * Refreshes the dashboard while it is open.
     * @returns Cleanup for pending requests and timers
     */
    () => {
      const controller = new AbortController();
      let timer: number;
      /**
       * Loads the next snapshot without overlapping requests.
       * @returns Nothing
       */
      async function load(): Promise<void> {
        try {
          const result = await loadNotifications(
            municipalityId,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setItems(result);
          setFailed(false);
        } catch {
          if (controller.signal.aborted) return;
          setFailed(true);
        }
        timer = window.setTimeout(load, 30000);
      }
      void load();
      /**
       * Stops updates when leaving the dashboard.
       * @returns Nothing
       */
      return () => {
        controller.abort();
        window.clearTimeout(timer);
      };
    },
    [municipalityId],
  );

  /**
   * Opens the case details and persists the read state.
   * @param item - The selected notification
   * @returns Nothing
   */
  async function open(item: CaseNotification): Promise<void> {
    setSelected(item);
    setSaveFailed(false);
    if (item.isRead || opened.has(item.uuid)) return;
    try {
      await markRead(municipalityId, item.uuid);
      setOpened(
        /**
         * Preserves concurrent reads while the next snapshot is pending.
         * @param previous - Successfully opened notifications
         * @returns The updated set of read identifiers
         */
        (previous) => new Set(previous).add(item.uuid),
      );
    } catch {
      setSaveFailed(true);
    }
  }
  /**
   * Returns focus to the notification action.
   * @returns Nothing
   */
  function close(): void {
    setSelected(undefined);
  }

  const formatter = new Intl.DateTimeFormat(i18n.language, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Copenhagen',
  });
  let count = 0;
  const cards: ReactElement[] = [];
  for (const item of items ?? []) {
    const isRead = item.isRead || opened.has(item.uuid);
    if (!isRead) count++;
    const label = t('case', { number: item.application.caseNumber });
    const action = t(item.feedback ? 'viewMessage' : 'viewCase');
    /**
     * Opens this card's case or message.
     * @returns Nothing
     */
    function show(): void {
      void open(item);
    }
    cards.push(
      <Paper
        component="li"
        key={item.uuid}
        sx={{
          p: 2,
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { sm: 'center' },
          gap: 2,
          borderRadius: 2,
          overflowWrap: 'anywhere',
        }}
      >
        <Box sx={{ flex: 1 }}>
          <Typography component="h3" sx={{ fontWeight: 600 }}>
            {label} – {t(isRead ? 'read' : 'unread')}
          </Typography>
          <Typography>{t(item.feedback ? 'message' : 'progress')}</Typography>
          <Typography
            color="text.secondary"
            component="time"
            dateTime={item.date}
            variant="body2"
          >
            {formatter.format(new Date(item.date))}
          </Typography>
        </Box>
        <Button
          aria-label={`${action} – ${label}`}
          onClick={show}
          sx={{ minWidth: 155, minHeight: 44 }}
          variant={isRead ? 'outlined' : 'contained'}
        >
          {action}
        </Button>
      </Paper>,
    );
  }
  return (
    <>
      {failed && <Alert severity="error">{t('error')}</Alert>}
      {!items && !failed && <output>{t('loading')}</output>}
      {items && (
        <>
          <Typography aria-live="polite" component="h2" variant="h5">
            {t('heading', { count })}
          </Typography>
          {!items.length && <p>{t('empty')}</p>}
          <Stack component="ul" spacing={2} sx={{ p: 0, listStyle: 'none' }}>
            {cards}
          </Stack>
        </>
      )}
      {saveFailed && !selected && (
        <Alert severity="error">{t('saveError')}</Alert>
      )}
      <Dialog
        aria-labelledby="notification-case"
        fullWidth
        onClose={close}
        open={Boolean(selected)}
        sx={{ overflowWrap: 'anywhere' }}
      >
        {selected && (
          <>
            <DialogTitle id="notification-case">
              {t('case', { number: selected.application.caseNumber })}
            </DialogTitle>
            <DialogContent>
              <Typography sx={{ fontWeight: 600 }}>
                {selected.application.title}
              </Typography>
              {selected.feedback ? (
                <Typography sx={{ whiteSpace: 'pre-wrap' }}>
                  {selected.feedback.message}
                </Typography>
              ) : (
                <>
                  <Typography>
                    {t('reference')}: {selected.application.applicantReference}
                  </Typography>
                  <Typography>
                    {t('status')}: {t(selected.application.status)}
                  </Typography>
                </>
              )}
              {saveFailed && <Alert severity="error">{t('saveError')}</Alert>}
            </DialogContent>
            <DialogActions>
              <Button onClick={close}>{t('close')}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
}

/**
 * Renders notifications for a validated municipality.
 * @param municipalityId - The dashboard municipality
 * @returns A list scoped to this municipality
 */
function renderNotifications(municipalityId: number): ReactElement {
  return <Notifications key={municipalityId} municipalityId={municipalityId} />;
}

/**
 * Reuses the caseworker navigation for the dashboard.
 * @returns The dashboard page
 */
export default function DashboardPage(): ReactElement {
  return (
    <CaseWorkerLayout
      renderContent={renderNotifications}
      section="dashboard"
      title="Dashboard"
    />
  );
}
