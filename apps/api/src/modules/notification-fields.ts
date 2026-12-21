import type { Prisma } from '../generated/prisma/client.js';
export const detailFields = {
  caseNumber: true,
  accessWays: true,
  trafficChanges: true,
  roadUsePermit: {
    select: {
      startDate: true,
      endDate: true,
      usage: true,
      isEvent: true,
      usageDescription: true,
      materials: {
        select: { uuid: true, type: true, amount: true, description: true },
      },
    },
  },
  areas: {
    select: {
      uuid: true,
      roadName: true,
      houseNumberFrom: true,
      houseNumberTo: true,
      postalCode: true,
      city: true,
      alternativeDescription: true,
      areaSize: { select: { areaInSquareMeters: true } },
    },
  },
  contactPersons: {
    select: { uuid: true, name: true, phoneNumber: true, email: true },
  },
  documents: { select: { uuid: true, name: true } },
} satisfies Prisma.ApplicationSelect;

export type AssignedApplication = Prisma.ApplicationGetPayload<{
  select: typeof detailFields;
}>;

export const notificationFields = {
  uuid: true,
  date: true,
  isRead: true,
  application: {
    select: {
      caseNumber: true,
      title: true,
      applicantReference: true,
      status: true,
    },
  },
  feedback: { select: { message: true } },
} satisfies Prisma.NotificationSelect;

export type CaseNotification = Prisma.NotificationGetPayload<{
  select: typeof notificationFields;
}>;
