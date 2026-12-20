import { Box, Link, Typography } from '@mui/material';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AreaMapExcerpt } from '../../../components/ui/map/AreaMapExcerpt.js';
import {
  availabilityLabelKeys,
  formatPhoneNumber,
} from '../../../features/contact-persons/contact-person-labels.js';
import type { ReviewApplication } from '../../../types/application-feedback.types.js';
import { formatReadableDate } from '../../../utils/format-date.js';
import { PermitTable } from '../../application-page/create-road-permit/PermitTable.js';
import { SummaryFacts } from '../../application-page/create-road-permit/pages/SummaryAndSubmissionPage.js';
import {
  getMaterialTypes,
  getTrafficChangeLabels,
} from '../../application-page/create-road-permit/permitOptions.js';
import { getTrafficMeasureLabels } from '../../application-page/create-road-permit/trafficMeasures.js';
import {
  directionLabelKeys,
  roadOwnershipLabelKeys,
  roadSectionLabelKeys,
  roadSideLabelKeys,
} from '../../areas-page/area-labels.js';
import { getUsageLabel } from '../feedback-labels.js';
import type { FeedbackEditor } from '../use-application-feedback.js';
import { ReviewItem } from './review-item.js';

interface SectionProps {
  application: ReviewApplication;
  /** Left out in the summary, where the application is only read. */
  feedback?: FeedbackEditor;
  headingLevel?: 'h3' | 'h4';
}

/**
 * Stacks the items of a section with even spacing.
 * @param props - The items to stack
 * @returns The stacked items
 */
function SectionStack({ children }: { children: ReactNode }): ReactElement {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {children}
    </Box>
  );
}

/**
 * Shows the title, which can be commented on, and the municipality.
 * @param props - The application and optional feedback
 * @returns The title section
 */
export function TitleSection({
  application,
  feedback,
  headingLevel = 'h3',
}: SectionProps): ReactElement {
  const { t } = useTranslation();

  return (
    <SectionStack>
      <ReviewItem
        feedback={feedback}
        heading={t('permit.municipality.title')}
        headingLevel={headingLevel}
        target={{ category: 'title', itemId: null }}
      >
        <Typography sx={{ overflowWrap: 'anywhere' }}>
          {application.title}
        </Typography>
      </ReviewItem>
      <SummaryFacts
        entries={[
          [t('permit.municipality.label'), application.municipalityName],
        ]}
        singleColumn
      />
    </SectionStack>
  );
}

/**
 * Shows the usage and the areas. Only the areas can be commented on.
 * @param props - The application and optional feedback
 * @returns The usage section
 */
export function UsageSection({
  application,
  feedback,
  headingLevel = 'h3',
}: SectionProps): ReactElement {
  const { t, i18n } = useTranslation();
  const { usageDetails } = application;

  return (
    <SectionStack>
      <SummaryFacts
        entries={[
          [
            t('permit.usage.startDate'),
            usageDetails &&
              formatReadableDate(usageDetails.startDate, i18n.resolvedLanguage),
          ],
          [
            t('permit.usage.endDate'),
            usageDetails &&
              formatReadableDate(usageDetails.endDate, i18n.resolvedLanguage),
          ],
          [t('permit.usage.label'), getUsageLabel(t, application)],
        ]}
      />
      {application.areas.length === 0 && (
        <Typography>{t('applicationFeedback.noAreas')}</Typography>
      )}
      {application.areas.map((area, index) => (
        <ReviewItem
          feedback={feedback}
          heading={t('areas.cardTitle', {
            number: index + 1,
            road: area.roadName,
          })}
          headingLevel={headingLevel}
          key={area.uuid}
          target={{ category: 'areas', itemId: area.uuid }}
        >
          <SummaryFacts
            entries={[
              [t('areas.fields.postalCode'), area.postalCode],
              [
                t('areas.fields.roadOwnership'),
                area.roadOwnership &&
                  t(roadOwnershipLabelKeys[area.roadOwnership]),
              ],
              [t('areas.fields.houseNumberFrom'), area.houseNumberFrom],
              [t('areas.fields.houseNumberTo'), area.houseNumberTo],
              [
                t('areas.fields.alternativeDescription'),
                area.alternativeDescription,
              ],
              [
                t('areas.fields.roadSection'),
                area.roadSection && t(roadSectionLabelKeys[area.roadSection]),
              ],
              // The applicant only describes the road element for "Other".
              ...(area.roadSection === 'Other'
                ? ([
                    [
                      t('areas.fields.roadSectionDescription'),
                      area.roadSectionDescription,
                    ],
                  ] satisfies [string, ReactNode][])
                : []),
              [
                t('areas.fields.roadSide'),
                area.roadSide && t(roadSideLabelKeys[area.roadSide]),
              ],
              [
                t('areas.fields.lengthInMeters'),
                area.lengthInMeters?.toLocaleString(i18n.resolvedLanguage),
              ],
              [
                t('areas.fields.widthInMeters'),
                area.widthInMeters?.toLocaleString(i18n.resolvedLanguage),
              ],
              [
                t('areas.fields.areaInSquareMeters'),
                area.areaInSquareMeters?.toLocaleString(i18n.resolvedLanguage),
              ],
              // Only excavation permits have a direction and a depth.
              ...(application.type === 'ExcavationPermit'
                ? ([
                    [
                      t('areas.fields.direction'),
                      area.direction && t(directionLabelKeys[area.direction]),
                    ],
                    [
                      t('areas.fields.depthInMeters'),
                      area.depthInMeters?.toLocaleString(i18n.resolvedLanguage),
                    ],
                  ] satisfies [string, ReactNode][])
                : []),
            ]}
          />
          {feedback && (
            <AreaMapExcerpt
              houseNumberFrom={area.houseNumberFrom}
              houseNumberTo={area.houseNumberTo}
              postalCode={area.postalCode}
              roadName={area.roadName}
            />
          )}
        </ReviewItem>
      ))}
    </SectionStack>
  );
}

/**
 * Shows the material list, where each material can be commented on.
 * @param props - The application and optional feedback
 * @returns The materials section
 */
export function MaterialsSection({
  application,
  feedback,
  headingLevel = 'h3',
}: SectionProps): ReactElement {
  const { t } = useTranslation();
  const materialTypes = getMaterialTypes(t);

  return (
    <SectionStack>
      {application.materials.length === 0 && (
        <Typography>{t('permit.materials.empty')}</Typography>
      )}
      {application.materials.map((material) => (
        <ReviewItem
          feedback={feedback}
          heading={materialTypes[material.type] ?? material.type}
          headingLevel={headingLevel}
          key={material.id}
          target={{ category: 'materials', itemId: material.id }}
        >
          <SummaryFacts
            entries={[
              [t('permit.materials.quantity'), material.quantity],
              [t('permit.materials.notes'), material.notes],
            ]}
          />
        </ReviewItem>
      ))}
    </SectionStack>
  );
}

/**
 * Shows the actors with their contact persons. Comments about a contact
 * person are made on the actor.
 * @param props - The application and optional feedback
 * @returns The actors section
 */
export function ActorsSection({
  application,
  feedback,
  headingLevel = 'h3',
}: SectionProps): ReactElement {
  const { t } = useTranslation();

  return (
    <SectionStack>
      {application.actors.length === 0 && (
        <Typography>{t('applicationFeedback.noActors')}</Typography>
      )}
      {application.actors.map((actor) => (
        <ReviewItem
          feedback={feedback}
          heading={actor.name}
          headingLevel={headingLevel}
          key={actor.uuid}
          target={{ category: 'actors', itemId: actor.uuid }}
        >
          <SummaryFacts
            entries={[
              [t('actors.role'), t(`actors.roles.${actor.role}`)],
              [t('actors.phoneNumber'), formatPhoneNumber(actor.phoneNumber)],
              [t('actors.email'), actor.email],
              [
                t('actors.address'),
                `${actor.address.street} ${actor.address.houseNumber}, ${actor.address.postalCode} ${actor.address.city}`,
              ],
              [t('permit.summary.cvr'), actor.cvrNumber],
              [t('permit.summary.department'), actor.department],
            ]}
          />
          {actor.contactPersons.length > 0 && (
            <Typography
              component={headingLevel === 'h3' ? 'h4' : 'h5'}
              sx={{ fontWeight: 600 }}
            >
              {t('actors.contacts')}
            </Typography>
          )}
          {actor.contactPersons.map((person) => (
            <SummaryFacts
              entries={[
                [t('permit.contact.name'), person.name],
                [
                  t('permit.contact.availability'),
                  t(availabilityLabelKeys[person.availability]),
                ],
                [
                  t('permit.contact.phone'),
                  formatPhoneNumber(person.phoneNumber),
                ],
                [t('permit.contact.email'), person.email],
              ]}
              key={person.uuid}
            />
          ))}
        </ReviewItem>
      ))}
    </SectionStack>
  );
}

/**
 * Shows the road marking, which is commented on as a whole.
 * @param props - The application and optional feedback
 * @returns The road marking section
 */
export function RoadMarkingSection({
  application,
  feedback,
  headingLevel = 'h3',
}: SectionProps): ReactElement {
  const { t } = useTranslation();
  const changeLabels = getTrafficChangeLabels(t);
  const measureLabels = getTrafficMeasureLabels(t);
  const { trafficChanges, accessWays, trafficPrecautions } =
    application.roadMarking;

  return (
    <ReviewItem
      feedback={feedback}
      heading={t('permit.roadMarking.selectedMeasures')}
      headingLevel={headingLevel}
      target={{ category: 'roadMarking', itemId: null }}
    >
      <SummaryFacts
        entries={[
          [
            t('permit.roadMarking.changes'),
            trafficChanges
              .map((change) => changeLabels[change] ?? change)
              .join('\n'),
          ],
          [t('permit.roadMarking.accessWays'), accessWays],
        ]}
      />
      {trafficPrecautions.length > 0 ? (
        <PermitTable
          columns={[
            { label: t('permit.roadMarking.measureColumn') },
            { label: t('permit.roadMarking.protectionColumn') },
            { label: t('permit.roadMarking.scopeColumn') },
            { label: t('permit.roadMarking.descriptionColumn') },
          ]}
          label={t('permit.roadMarking.selectedMeasures')}
          rows={trafficPrecautions.map((measure) => {
            const labels = measureLabels[measure.type];
            return {
              id: measure.type,
              cells: [
                measure.type,
                labels?.protection ?? measure.protectionLevel,
                labels?.scope ?? measure.scope,
                labels?.description ?? measure.description,
              ],
            };
          })}
        />
      ) : (
        <Typography>{t('permit.roadMarking.noMeasures')}</Typography>
      )}
    </ReviewItem>
  );
}

/**
 * Shows the uploaded documents and sign plans, commented on as a whole.
 * @param props - The application and optional feedback
 * @returns The documents section
 */
export function DocumentsSection({
  application,
  feedback,
  headingLevel = 'h3',
}: SectionProps): ReactElement {
  const { t, i18n } = useTranslation();

  return (
    <ReviewItem
      feedback={feedback}
      heading={t('documents.listTitle')}
      headingLevel={headingLevel}
      target={{ category: 'documents', itemId: null }}
    >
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
              // A new tab keeps the comments that are not sent yet.
              <Link
                href={document.url}
                key="name"
                rel="noopener noreferrer"
                sx={{
                  alignItems: 'center',
                  display: 'inline-flex',
                  minHeight: 44,
                }}
                target="_blank"
              >
                {t('applicationFeedback.openDocument', { name: document.name })}
              </Link>,
              document.documentType === 'SignPlan'
                ? t('documents.documentTypes.signPlan')
                : t('documents.documentTypes.other'),
              formatReadableDate(document.date, i18n.resolvedLanguage),
            ],
          }))}
        />
      ) : (
        <Typography>{t('documents.empty')}</Typography>
      )}
    </ReviewItem>
  );
}
