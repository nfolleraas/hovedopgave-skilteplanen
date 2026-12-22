import { Box, Divider, Link, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  SummaryFacts,
  SummarySection,
} from '../../../components/ui/summary/summary-parts.js';
import { visuallyHidden } from '../../../components/ui/visuallyHidden.js';
import { availabilityLabelKeys } from '../../../features/contact-persons/contact-person-labels.js';
import type {
  ApplicationDetails,
  ReviewAddress,
} from '../../../types/application-review.types.js';
import { PermitTable } from '../../application-page/create-road-permit/PermitTable.js';
import {
  getMaterialTypes,
  getTrafficChangeLabels,
} from '../../application-page/create-road-permit/permitOptions.js';
import { getTrafficMeasureLabels } from '../../application-page/create-road-permit/trafficMeasures.js';
import {
  formatReviewDate,
  getApplicationTypeLabels,
  getStatusLabels,
  getStoredUsageLabels,
} from '../application-review-labels.js';

interface ApplicationReviewSummaryProps {
  application: ApplicationDetails;
}

/**
 * Formats an address on one line.
 * @param address - The address to format
 * @returns The address, such as `Vestergade 4, 5000 Odense C`
 */
function formatAddress(address: ReviewAddress): string {
  return `${address.street} ${address.houseNumber}, ${address.postalCode} ${address.city}`;
}

/**
 * Shows the submitted application and its documents for review
 * (UC-008 steps 3–4).
 * @param props - The application to show
 * @returns The read-only application summary
 */
export function ApplicationReviewSummary({
  application,
}: ApplicationReviewSummaryProps): ReactElement {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const { permit, applicant } = application;
  const materialTypes = getMaterialTypes(t);
  const trafficChanges = getTrafficChangeLabels(t);
  const trafficMeasures = getTrafficMeasureLabels(t);
  const usageLabels = getStoredUsageLabels(t);
  const documentTypes = {
    SignPlan: t('documents.documentTypes.signPlan'),
    Other: t('documents.documentTypes.other'),
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <SummaryFacts
        entries={[
          [t('applicationReview.details.caseNumber'), application.caseNumber],
          [
            t('applicationReview.details.status'),
            getStatusLabels(t)[application.status],
          ],
          [t('permit.municipality.title'), application.title],
          [
            t('applicationReview.details.type'),
            getApplicationTypeLabels(t)[application.type],
          ],
          [t('permit.municipality.label'), application.municipalityName],
          [
            t('permit.usage.label'),
            permit && (usageLabels[permit.usage] ?? permit.usage),
          ],
          [
            t('permit.usage.startDate'),
            permit && formatReviewDate(permit.startDate, language),
          ],
          [
            t('permit.usage.endDate'),
            permit && formatReviewDate(permit.endDate, language),
          ],
        ]}
      />
      {permit?.usageDescription && (
        <SummaryFacts
          entries={[
            [
              t('applicationReview.details.usageDescription'),
              permit.usageDescription,
            ],
          ]}
          singleColumn
        />
      )}
      <Divider />
      <SummarySection title={t('permit.materials.list')}>
        {permit?.materials.length ? (
          <PermitTable
            columns={[
              { label: t('permit.steps.materials') },
              { label: t('permit.materials.quantity'), align: 'right' },
              { label: t('applicationReview.details.notes') },
            ]}
            label={t('permit.materials.list')}
            rows={permit.materials.map((material) => ({
              id: material.uuid,
              cells: [
                materialTypes[material.type] ?? material.type,
                material.amount,
                material.description || '—',
              ],
            }))}
          />
        ) : (
          <Typography>{t('applicationReview.details.noMaterials')}</Typography>
        )}
      </SummarySection>
      <Divider />
      <SummarySection title={t('actors.title')}>
        {application.actors.length === 0 && (
          <Typography>{t('applicationReview.details.noActors')}</Typography>
        )}
        {application.actors.map((actor) => (
          <Box
            key={actor.uuid}
            sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            <SummaryFacts
              entries={[
                [t('actors.role'), t(`actors.roles.${actor.role}`)],
                [t('actors.name'), actor.name],
                [t('actors.phoneNumber'), actor.phoneNumber],
                [t('actors.email'), actor.email],
                [t('actors.address'), formatAddress(actor.address)],
                [t('permit.summary.cvr'), actor.cvrNumber],
                [t('permit.summary.department'), actor.department],
              ]}
            />
            {actor.contactPersons.length > 0 && (
              <PermitTable
                columns={[
                  { label: t('permit.contact.name') },
                  { label: t('permit.contact.availability') },
                  { label: t('permit.contact.phone') },
                  { label: t('permit.contact.email') },
                ]}
                label={t('applicationReview.details.contactsFor', {
                  name: actor.name,
                })}
                rows={actor.contactPersons.map((person) => ({
                  id: person.uuid,
                  cells: [
                    person.name,
                    t(availabilityLabelKeys[person.availability]),
                    person.phoneNumber,
                    person.email,
                  ],
                }))}
              />
            )}
          </Box>
        ))}
      </SummarySection>
      <Divider />
      <SummarySection title={t('permit.usage.location')}>
        {application.areas.length === 0 && (
          <Typography>{t('applicationReview.details.noAreas')}</Typography>
        )}
        {application.areas.map((area) => (
          <SummaryFacts
            entries={[
              [t('permit.usage.road'), area.roadName],
              [t('permit.usage.postalCode'), area.postalCode],
              [t('permit.usage.houseNumberFrom'), area.houseNumberFrom],
              [t('permit.usage.houseNumberTo'), area.houseNumberTo],
              [t('permit.usage.city'), area.city],
              [
                t('permit.usage.locationDescription'),
                area.alternativeDescription,
              ],
            ]}
            key={area.uuid}
          />
        ))}
      </SummarySection>
      <Divider />
      <SummarySection title={t('permit.steps.roadMarking')}>
        <SummaryFacts
          entries={[
            [
              t('permit.roadMarking.changes'),
              application.trafficChanges
                .map((change) => trafficChanges[change] ?? change)
                .join('\n'),
            ],
            [t('permit.roadMarking.accessWays'), application.accessWays],
          ]}
        />
        <Typography component="h4" variant="h6">
          {t('permit.roadMarking.selectedMeasures')}
        </Typography>
        {application.trafficCalmingMeasures.length > 0 ? (
          <PermitTable
            columns={[
              { label: t('permit.roadMarking.measureColumn') },
              { label: t('permit.roadMarking.protectionColumn') },
              { label: t('permit.roadMarking.scopeColumn') },
              { label: t('permit.roadMarking.descriptionColumn') },
            ]}
            label={t('permit.roadMarking.selectedMeasures')}
            rows={application.trafficCalmingMeasures.map((measure) => ({
              id: measure.id,
              cells: [
                measure.type,
                measure.protectionLevel,
                trafficMeasures[measure.type]?.scope ?? measure.scope,
                trafficMeasures[measure.type]?.description ??
                  measure.description,
              ],
            }))}
          />
        ) : (
          <Typography>{t('permit.roadMarking.noMeasures')}</Typography>
        )}
      </SummarySection>
      <Divider />
      <SummarySection title={t('documents.title')}>
        {application.documents.length > 0 ? (
          <PermitTable
            columns={[
              { label: t('documents.table.name') },
              { label: t('documents.table.documentType') },
              { label: t('documents.table.createdAt') },
            ]}
            label={t('documents.listTitle')}
            rows={application.documents.map((document) => ({
              id: document.uuid,
              cells: [
                <Link
                  href={document.url}
                  key="name"
                  rel="noopener noreferrer"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 44,
                  }}
                  target="_blank"
                >
                  {document.name}
                  <Box component="span" sx={visuallyHidden}>
                    {t('applicationReview.details.opensInNewTab')}
                  </Box>
                </Link>,
                documentTypes[document.documentType],
                formatReviewDate(document.date, language),
              ],
            }))}
          />
        ) : (
          <Typography>{t('documents.empty')}</Typography>
        )}
      </SummarySection>
      <Divider />
      <SummarySection title={t('applicationReview.details.applicant')}>
        {applicant ? (
          <SummaryFacts
            entries={[
              [t('permit.summary.name'), applicant.name],
              [
                t('permit.summary.address1'),
                applicant.address && formatAddress(applicant.address),
              ],
              [t('actors.phoneNumber'), applicant.phoneNumber],
              [t('permit.summary.email'), applicant.email],
              [t('permit.summary.cvr'), applicant.cvrNumber],
            ]}
          />
        ) : (
          <Typography>{t('applicationReview.details.noApplicant')}</Typography>
        )}
      </SummarySection>
    </Box>
  );
}
