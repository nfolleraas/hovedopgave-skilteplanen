import { Alert, Box, Button, Paper, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { AreaMapExcerpt } from '../../../components/ui/map/AreaMapExcerpt';
import type { RoadOwnership } from '../../../constants/domain-enums.js';
import type {
  AreaFormField,
  AreaFormValues,
} from '../../../types/area.types.js';
import type { AreaSource } from '../area-edit-state.js';
import {
  areaFieldLabelKeys,
  areaSourceLabelKeys,
  roadOwnershipLabelKeys,
} from '../area-labels.js';
import type { AreaFieldErrors, AreaFieldSet } from '../area-validation.js';
import { areaCardIds } from './area-card-ids.js';
import { AreaForm } from './area-form.js';

export interface AreaDetails {
  postalCode: string;
  houseNumberFrom: string | null;
  houseNumberTo: string | null;
  alternativeDescription: string | null;
}

const detailFields = [
  'houseNumberFrom',
  'houseNumberTo',
  'alternativeDescription',
] as const satisfies readonly (keyof AreaDetails & AreaFormField)[];

interface AreaCardProps {
  areaKey: string;
  number: number;
  roadName: string;
  roadOwnership: RoadOwnership | '';
  /** Whether the road was found on the map or typed in manually. */
  source: AreaSource;
  /** Saved location details shown while the card is collapsed. */
  details: AreaDetails | null;
  isExpanded: boolean;
  isMissingFields: boolean;
  canEditApplication: boolean;
  roadEditable: boolean;
  fieldSet: AreaFieldSet;
  draft: AreaFormValues | null;
  errors: AreaFieldErrors;
  /** True after the user tried to save, so every error is shown. */
  showAllErrors: boolean;
  isSaving: boolean;
  saveError: string | null;
  onEdit: () => void;
  onDelete: () => void;
  onChange: (field: AreaFormField, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

/**
 * Card for one area. A collapsed card shows the road and saved details; an
 * expanded card shows the form to edit the area.
 * @param props - The area values, edit state, errors and event handlers
 * @returns The rendered card
 */
export function AreaCard({
  areaKey,
  number,
  roadName,
  roadOwnership,
  source,
  details,
  isExpanded,
  isMissingFields,
  canEditApplication,
  roadEditable,
  fieldSet,
  draft,
  errors,
  showAllErrors,
  isSaving,
  saveError,
  onEdit,
  onDelete,
  onChange,
  onSave,
  onCancel,
}: AreaCardProps) {
  const { t } = useTranslation();
  const titleId = areaCardIds.title(areaKey);
  const roadId = areaCardIds.road(areaKey);
  // Used in button labels and messages, where the full name is needed.
  const title = t('areas.cardTitle', {
    number,
    road: roadName || t('areas.newRoad'),
  });
  // Third level below the area number and the road: road status and source.
  const statusParts = [
    roadOwnership && t(roadOwnershipLabelKeys[roadOwnership]),
    t(areaSourceLabelKeys[source]),
  ].filter(Boolean);

  return (
    <Paper
      aria-labelledby={`${titleId} ${roadId}`}
      component="section"
      sx={{
        border: isExpanded ? '2px solid #1562AD' : '1px solid #BDBDBD',
        p: 2,
      }}
      variant="outlined"
    >
      <Box
        sx={{
          alignItems: 'flex-start',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1,
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Typography
            component="h4"
            id={titleId}
            sx={{ fontSize: '1.375rem', fontWeight: 600, lineHeight: 1.4 }}
            tabIndex={-1}
          >
            {t('areas.areaNumber', { number })}
          </Typography>
          <Typography
            component="h5"
            id={roadId}
            sx={{ fontSize: '1.125rem', fontWeight: 500 }}
            variant="body1"
          >
            {roadName || t('areas.newRoad')}
          </Typography>
          <Typography color="text.secondary" variant="body1">
            {statusParts.join(' · ')}
            {!isExpanded && isMissingFields && (
              <>
                {' · '}
                <Box component="span" sx={{ color: 'error.main' }}>
                  {t('areas.missingInfo')}
                </Box>
              </>
            )}
          </Typography>
        </Box>
        {canEditApplication && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            {!isExpanded && (
              <Button
                aria-label={t('areas.editArea', { area: title })}
                id={areaCardIds.edit(areaKey)}
                onClick={onEdit}
                size="small"
                variant="outlined"
              >
                {t('areas.edit')}
              </Button>
            )}
            <Button
              aria-label={t('areas.deleteAreaFor', { area: title })}
              color="error"
              id={areaCardIds.delete(areaKey)}
              onClick={onDelete}
              size="small"
              variant="outlined"
            >
              {t('areas.delete')}
            </Button>
          </Box>
        )}
      </Box>

      {!isExpanded && details && (
        <Box
          sx={{
            alignItems: 'start',
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', md: '1fr 280px' },
            mt: 1,
          }}
        >
          <Box
            component="dl"
            sx={{
              alignContent: 'start',
              columnGap: 3,
              display: 'grid',
              gridTemplateColumns: 'max-content max-content minmax(0, 1fr)',
              m: 0,
              rowGap: 0.5,
            }}
          >
            {detailFields.map((field) => {
              // The fields sit side by side. A written description gets its
              // label on its own line, with the text below it at full width;
              // its wrapper uses `display: contents` so both join the grid.
              const isDescription =
                field === 'alternativeDescription' && Boolean(details[field]);
              return (
                <Box
                  key={field}
                  sx={{
                    display: isDescription ? 'contents' : 'flex',
                    gap: 0.5,
                  }}
                >
                  <Typography
                    color="text.secondary"
                    component="dt"
                    sx={{
                      flexShrink: 0,
                      gridColumn: isDescription ? '1 / -1' : undefined,
                    }}
                    variant="body1"
                  >
                    {t(areaFieldLabelKeys[field])}:
                  </Typography>
                  <Typography
                    component="dd"
                    sx={{
                      gridColumn: isDescription ? '1 / -1' : undefined,
                      m: 0,
                      minWidth: 0,
                      overflowWrap: 'anywhere',
                    }}
                    variant="body1"
                  >
                    {details[field] || '–'}
                  </Typography>
                </Box>
              );
            })}
          </Box>
          <AreaMapExcerpt
            houseNumberFrom={details.houseNumberFrom}
            houseNumberTo={details.houseNumberTo}
            postalCode={details.postalCode}
            roadName={roadName}
          />
        </Box>
      )}

      {isExpanded && draft && (
        <Box sx={{ mt: 2 }}>
          <AreaForm
            disabled={isSaving}
            errors={errors}
            fieldSet={fieldSet}
            idPrefix={`area-${areaKey}`}
            onChange={onChange}
            roadEditable={roadEditable}
            showAllErrors={showAllErrors}
            values={draft}
          />
          {saveError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {saveError}
            </Alert>
          )}
          <Box
            sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 2 }}
          >
            <Button disabled={isSaving} onClick={onCancel} variant="outlined">
              {t('areas.cancel')}
            </Button>
            <Button disabled={isSaving} onClick={onSave} variant="contained">
              {t('areas.save')}
            </Button>
          </Box>
        </Box>
      )}
    </Paper>
  );
}
