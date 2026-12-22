import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import {
  type CaseNotification,
  loadNotifications,
  markRead,
} from '../../api/notifications.api.js';
import { reportError } from '../../lib/report-error.js';
import ApplicationDetails from './application-details.js';
import NotificationDialog from './notification-dialog.js';

/**
 * Displays the assigned cases with the newest activity first.
 * @param props - The selected municipality
 * @returns The notification list and the selected case details
 */
export function Notifications({
  municipalityId,
}: {
  municipalityId: number;
}): ReactElement {
  const { t } = useTranslation('translation', {
    keyPrefix: 'caseworker.dashboard',
  });
  const [items, setItems] = useState<CaseNotification[]>();
  const [selected, setSelected] = useState<CaseNotification>();
  const [failed, setFailed] = useState(false);
  const latestOpen = useRef<symbol | null>(null);
  const [failedRead, setFailedRead] = useState<string>();
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  useEffect(
    /**
     * Refreshes the dashboard while it is open.
     * @returns Cleanup for pending requests and timers
     */
    () => {
      const controller = new AbortController();
      let cancelled = false;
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
          if (cancelled) return;
          setItems(result);
          setSelected(
            /**
             * Refreshes the open dialog only while the notification is accessible.
             * @param current - The previously selected notification
             * @returns The latest notification or no selection
             */
            (current) => {
              if (!current) return undefined;
              for (const item of result) {
                if (item.uuid === current.uuid) return item;
              }
              return undefined;
            },
          );
          setFailed(false);
        } catch (error: unknown) {
          if (cancelled) return;
          reportError('Loading caseworker notifications failed', error);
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
        cancelled = true;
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
    const attempt = Symbol(item.uuid);
    latestOpen.current = attempt;
    setFailedRead(undefined);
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
    } catch (error: unknown) {
      reportError('Marking a caseworker notification as read failed', error);
      if (latestOpen.current === attempt) setFailedRead(item.uuid);
    }
  }
  /**
   * Returns focus to the notification action.
   * @returns Nothing
   */
  function close(): void {
    setSelected(undefined);
  }

  const [params] = useSearchParams();
  const caseNumber = params.get('sag');
  if (caseNumber !== null) {
    return (
      <ApplicationDetails
        caseNumber={caseNumber}
        failed={failed}
        items={items}
        municipalityId={municipalityId}
      />
    );
  }

  return (
    <>
      {failed && <Alert severity="error">{t('error')}</Alert>}
      {!items && !failed && <output>{t('loading')}</output>}
      {items && <NotificationList items={items} open={open} opened={opened} />}
      {failedRead && !selected && (
        <Alert severity="error">{t('saveError')}</Alert>
      )}
      <NotificationDialog
        close={close}
        saveFailed={selected !== undefined && failedRead === selected.uuid}
        selected={selected}
      />
    </>
  );
}

/**
 * Displays the unread count and actions for the loaded notifications.
 * @param props - Dashboard items, locally opened identifiers and open handler
 * @returns The notification list
 */
function NotificationList({
  items,
  opened,
  open,
}: {
  items: CaseNotification[];
  opened: ReadonlySet<string>;
  open: (item: CaseNotification) => Promise<void>;
}): ReactElement {
  const { t, i18n } = useTranslation('translation', {
    keyPrefix: 'caseworker.dashboard',
  });
  const formatter = useMemo(
    /**
     * Creates the timestamp formatter for the active language.
     * @returns A Copenhagen date and time formatter
     */
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Copenhagen',
      }),
    [i18n.language],
  );
  let count = 0;
  const cards: ReactElement[] = [];
  for (const item of items) {
    const isRead = item.isRead || opened.has(item.uuid);
    if (!isRead) count++;
    cards.push(
      <NotificationCard
        formatter={formatter}
        isRead={isRead}
        item={item}
        key={item.uuid}
        open={open}
      />,
    );
  }
  return (
    <>
      <Typography aria-live="polite" component="h2" variant="h5">
        {t('heading', { count })}
      </Typography>
      {!items.length && <p>{t('empty')}</p>}
      <Stack component="ul" spacing={2} sx={{ p: 0, listStyle: 'none' }}>
        {cards}
      </Stack>
    </>
  );
}

/**
 * Displays one notification and its action for opening the case or message.
 * @param props - Notification, read status, date formatter and open handler
 * @returns The notification card
 */
function NotificationCard({
  item,
  isRead,
  formatter,
  open,
}: {
  item: CaseNotification;
  isRead: boolean;
  formatter: Intl.DateTimeFormat;
  open: (item: CaseNotification) => Promise<void>;
}): ReactElement {
  const { t } = useTranslation('translation', {
    keyPrefix: 'caseworker.dashboard',
  });
  const label = item.application.title;
  const action = t(item.feedback ? 'viewMessage' : 'viewCase');
  /**
   * Opens this card's case or message.
   * @returns Nothing
   */
  function show(): void {
    void open(item);
  }
  return (
    <Paper
      component="li"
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
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          <Typography component="h3" sx={{ fontWeight: 600 }}>
            {label}
          </Typography>
          <Chip
            label={isRead ? t('read') : t('unread')}
            size="small"
            sx={{
              bgcolor: isRead ? '#F5F5F5' : '#F7F9FC',
              color: isRead ? '#616161' : 'primary.main',
              fontSize: '0.875rem',
              fontWeight: 600,
            }}
          />
        </Box>
        <Box
          component="dl"
          sx={{
            m: 0,
            mt: 1,
            display: 'grid',
            gridTemplateColumns: 'auto minmax(0, 1fr)',
            columnGap: 1.5,
            rowGap: 0.5,
            '& dt': { color: 'text.secondary', fontWeight: 600 },
            '& dd': { m: 0 },
          }}
        >
          <Typography component="dt" variant="body2">
            {t('event')}
          </Typography>
          <Typography component="dd">
            {t(item.feedback ? 'message' : 'progress')}
          </Typography>
          <Typography component="dt" variant="body2">
            {t('received')}
          </Typography>
          <Typography color="text.secondary" component="dd" variant="body2">
            <time dateTime={item.date}>
              {formatter.format(new Date(item.date))}
            </time>
          </Typography>
        </Box>
      </Box>
      <Button
        aria-label={`${action} – ${label}`}
        onClick={show}
        sx={{
          minWidth: 155,
          minHeight: 44,
          '&.MuiButton-outlined': { borderColor: 'primary.main' },
        }}
        variant={isRead ? 'outlined' : 'contained'}
      >
        {action}
      </Button>
    </Paper>
  );
}
