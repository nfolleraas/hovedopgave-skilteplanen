import { Alert, Stack, Typography } from '@mui/material';
import type { TFunction } from 'i18next';
import { type ReactElement, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type AssignedApplication,
  loadAssignedApplication,
} from '../../api/assigned-application.api.js';
import type { CaseNotification } from '../../api/notifications.api.js';
import { reportError } from '../../lib/report-error.js';
import {
  getMaterialTypes,
  getTrafficChangeLabels,
} from '../application-page/create-road-permit/permitOptions.js';

/**
 * Shows the submitted road permit without enabling applicant edits.
 * @param props - The selected notification, case and municipality
 * @returns Read-only permit sections or a loading or error message
 */
export default function PermitDetails({
  notification,
  municipalityId,
}: {
  notification: CaseNotification;
  municipalityId: number;
}): ReactElement {
  const { t } = useTranslation();
  const [details, setDetails] = useState<
    AssignedApplication | null | 'error'
  >();
  useEffect(
    /**
     * Cancels requests when leaving the selected case.
     * @returns Cleanup for this request
     */
    () => {
      const controller = new AbortController();
      let cancelled = false;
      /**
       * Loads the selected case and handles absent or invalid data.
       * @returns Nothing
       */
      async function load(): Promise<void> {
        try {
          const result = await loadAssignedApplication(
            municipalityId,
            notification.uuid,
            controller.signal,
          );
          if (!cancelled)
            setDetails(
              result?.caseNumber === notification.application.caseNumber
                ? result
                : null,
            );
        } catch (error: unknown) {
          if (cancelled) return;
          reportError('Loading assigned application details failed', error);
          setDetails('error');
        }
      }
      void load();
      /**
       * Cancels the pending detail request.
       * @returns Nothing
       */
      return () => {
        cancelled = true;
        controller.abort();
      };
    },
    [municipalityId, notification],
  );
  if (details === undefined)
    return <output>{t('caseworker.dashboard.detailsLoading')}</output>;
  if (details === null)
    return (
      <Alert severity="warning">{t('caseworker.dashboard.unavailable')}</Alert>
    );
  if (details === 'error')
    return (
      <Alert severity="error">{t('caseworker.dashboard.detailsError')}</Alert>
    );
  return <PermitSections details={details} />;
}

/**
 * Presents the available fields of a loaded application.
 * @param props - Validated application details
 * @returns The populated permit sections
 */
function PermitSections({
  details,
}: {
  details: AssignedApplication;
}): ReactElement {
  const { t, i18n } = useTranslation();
  const { date, number } = useMemo(
    /**
     * Creates the localized formatters shared by all sections.
     * @returns Date and quantity formatters
     */
    () => ({
      date: new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
        timeZone: 'Europe/Copenhagen',
      }),
      number: new Intl.NumberFormat(i18n.language),
    }),
    [i18n.language],
  );
  const traffic = getTrafficChangeLabels(t);
  const permit = details.roadUsePermit;
  const sections: ReactElement[] = [];
  /**
   * Groups related fields under an accessible heading when present.
   * @param title - Localized section name
   * @param rows - Display values
   * @returns Nothing
   */
  function section(title: string, rows: string[]): void {
    if (!rows.length) return;
    const lines: ReactElement[] = [];
    for (const row of rows)
      lines.push(<li key={`${lines.length}-${row}`}>{row}</li>);
    sections.push(
      <Stack key={title} spacing={0.5}>
        <Typography component="h3" variant="h6">
          {title}
        </Typography>
        <Stack component="ul" spacing={1} sx={{ pl: 2.5 }}>
          {lines}
        </Stack>
      </Stack>,
    );
  }
  if (permit) {
    const usage = usageLabel(permit, t);
    section(t('caseworker.dashboard.period'), [
      [usage, permit.usageDescription].filter(Boolean).join(' – '),
      date.formatRange(new Date(permit.startDate), new Date(permit.endDate)),
    ]);
  }
  section(t('caseworker.dashboard.areas'), formatAreas(details.areas, number));
  section(
    t('caseworker.dashboard.equipment'),
    formatEquipment(permit?.materials ?? [], number, t),
  );
  const changes: string[] = [];
  for (const change of details.trafficChanges)
    changes.push(traffic[change] ?? change);
  if (details.accessWays) changes.push(details.accessWays);
  section(t('caseworker.dashboard.traffic'), changes);
  const contacts: string[] = [];
  for (const person of details.contactPersons)
    contacts.push(
      [person.name, person.phoneNumber, person.email]
        .filter(Boolean)
        .join(' · '),
    );
  section(t('caseworker.dashboard.contacts'), contacts);
  const files: string[] = [];
  for (const file of details.documents) files.push(file.name);
  section(t('caseworker.dashboard.files'), files);
  return <>{sections}</>;
}

/**
 * Formats addresses and optional area measurements for the permit.
 * @param entries - The application's areas
 * @param number - Localized quantity formatter
 * @returns One display line per area
 */
function formatAreas(
  entries: AssignedApplication['areas'],
  number: Intl.NumberFormat,
): string[] {
  const areas: string[] = [];
  for (const area of entries) {
    const house = [area.houseNumberFrom, area.houseNumberTo]
      .filter(Boolean)
      .join('–');
    areas.push(
      [
        [area.roadName, house].filter(Boolean).join(' '),
        [area.postalCode, area.city].filter(Boolean).join(' '),
        area.alternativeDescription,
        area.areaSize &&
          `${number.format(area.areaSize.areaInSquareMeters)} m²`,
      ]
        .filter(Boolean)
        .join(', '),
    );
  }
  return areas;
}

/**
 * Translates the validated permit use or event label.
 * @param permit - Submitted permit
 * @param t - Active translator
 * @returns The usage label
 */
function usageLabel(
  permit: NonNullable<AssignedApplication['roadUsePermit']>,
  t: TFunction,
): string {
  if (permit.isEvent) return t('permit.usage.event');
  const labels = {
    AsphaltWork: t('permit.usage.asphaltWork'),
    Construction: t('permit.usage.construction'),
    Renovation: t('permit.usage.renovation'),
    MaterialSpace: t('permit.usage.materialSpace'),
    StreetFurnitureInstallation: t('permit.usage.streetFurnitureInstallation'),
    BannerInstallation: t('permit.usage.bannerInstallation'),
    SignInstallment: t('permit.usage.signInstallment'),
    MarketStand: t('permit.usage.marketStand'),
    OutdoorServing: t('permit.usage.outdoorServing'),
    WaterDischarge: t('permit.usage.waterDischarge'),
    ProductDisplay: t('permit.usage.productDisplay'),
    Other: t('permit.usage.other'),
  };
  return labels[permit.usage];
}

/**
 * Formats the submitted equipment quantities and descriptions.
 * @param entries - Materials on the permit
 * @param number - Localized quantity formatter
 * @param t - Active translator
 * @returns The equipment lines
 */
function formatEquipment(
  entries: NonNullable<AssignedApplication['roadUsePermit']>['materials'],
  number: Intl.NumberFormat,
  t: TFunction,
): string[] {
  const materials = getMaterialTypes(t);
  const equipment: string[] = [];
  for (const item of entries)
    equipment.push(
      [
        `${number.format(item.amount)} × ${materials[item.type] ?? item.type}`,
        item.description,
      ]
        .filter(Boolean)
        .join(' – '),
    );
  return equipment;
}
