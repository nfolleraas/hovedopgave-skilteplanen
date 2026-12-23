import type { TFunction } from 'i18next';

/** Maps stored material values to translated labels. */
export function getMaterialTypes(t: TFunction) {
  return {
    Banner: t('permit.materials.banner'),
    TemporarySign: t('permit.materials.temporarySign'),
    PermanentSign: t('permit.materials.permanentSign'),
    DrillingRig: t('permit.materials.drillingRig'),
    Container: t('permit.materials.container'),
    Crane: t('permit.materials.crane'),
    Truck: t('permit.materials.truck'),
    Lift: t('permit.materials.lift'),
    OfficeCabin: t('permit.materials.officeCabin'),
    WelfareCabin: t('permit.materials.welfareCabin'),
    TrenchlessUnit: t('permit.materials.trenchlessUnit'),
    ReliningUnit: t('permit.materials.reliningUnit'),
    Scaffolding: t('permit.materials.scaffolding'),
    LoadingTower: t('permit.materials.loadingTower'),
    Tent: t('permit.materials.tent'),
    Stage: t('permit.materials.stage'),
    Grandstand: t('permit.materials.grandstand'),
    Other: t('permit.materials.other'),
  } as Record<string, string>;
}

/**
 * Translates a usage identifier, including values saved by earlier clients.
 * @param t - The active translation function
 * @param usage - The stored or API-provided usage identifier
 * @returns The label or the original identifier for newly added types
 */
export function getUsageLabel(t: TFunction, usage: string): string {
  if (!usage) return '';
  if (usage === 'Arrangement') return t('permit.usage.event');
  if (usage === 'Byggearbejde') return t('permit.usage.construction');
  if (usage === 'Andet') return t('permit.usage.other');
  return t(`permit.usage.${usage[0].toLowerCase()}${usage.slice(1)}`, {
    defaultValue: usage,
  });
}

/** Maps stored traffic change values to translated labels. */
export function getTrafficChangeLabels(t: TFunction) {
  return {
    SpeedLimitWorkZone: t('permit.roadMarking.speedWorkers'),
    SpeedLimitTrafficSafety: t('permit.roadMarking.speedRoadUsers'),
    UnconditionalObligationInIntersection: t('permit.roadMarking.giveWay'),
    NoStoppingAndParking: t('permit.roadMarking.parking'),
    OnewayTraffic: t('permit.roadMarking.oneWay'),
  } as Record<string, string>;
}
