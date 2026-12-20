import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '../../generated/prisma/client.js';
import { ApplicationType, Status } from '../../generated/prisma/enums.js';
import { CaseWorkersService } from '../case-workers/case-workers.service.js';
import {
  type FeedbackBatch,
  type FeedbackCheck,
  FeedbackRepository,
} from './feedback.repository.js';
import { FeedbackService } from './feedback.service.js';

const applicationId = 'APP-1';
const application = {
  caseNumber: applicationId,
  title: 'Facaderenovering',
  type: ApplicationType.RoadUsePermit,
  status: Status.InProgress as Status,
  accessWays: null,
  applicantId: 'applicant-1',
  applicant: { name: 'Anders' },
  municipality: null,
  trafficChanges: [],
  trafficCalmingMeasures: [],
  documents: [],
  areas: [{ uuid: 'area-1' }],
  actors: [],
  roadUsePermit: null,
  feedbacks: [],
};

describe('FeedbackService', () => {
  const repository = {
    getSubmittedApplications: vi.fn(),
    getSubmittedApplication: vi.fn(),
    send: vi.fn(),
  };
  const caseWorkers = { resolveDemoActor: vi.fn() };
  let service: FeedbackService;

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.spyOn(Logger.prototype, 'log').mockReturnValue(undefined);
    caseWorkers.resolveDemoActor.mockReturnValue('SB-1');
    const module = await Test.createTestingModule({
      providers: [
        FeedbackService,
        { provide: FeedbackRepository, useValue: repository },
        { provide: CaseWorkersService, useValue: caseWorkers },
      ],
    }).compile();
    service = module.get(FeedbackService);
  });

  /**
   * Makes the repository run the check on a locked application.
   * @param locked - The application the check receives
   * @returns Nothing
   */
  function lockApplication(locked: object): void {
    repository.send.mockImplementation(
      async (_batch: FeedbackBatch, check: FeedbackCheck) => {
        check(locked as Parameters<FeedbackCheck>[0]);
        return { ...application, status: Status.ChangeRequired };
      },
    );
  }

  it('sends trimmed comments from the acting caseworker', async () => {
    lockApplication(application);

    const result = await service.send({
      applicationId,
      comments: [
        { category: 'title', message: ' Uklar titel. ' },
        { category: 'areas', itemId: 'area-1', message: 'Forkert husnr.' },
      ],
    });

    expect(repository.send).toHaveBeenCalledExactlyOnceWith(
      {
        caseNumber: applicationId,
        employeeNumber: 'SB-1',
        comments: [
          { category: 'title', itemId: null, message: 'Uklar titel.' },
          { category: 'areas', itemId: 'area-1', message: 'Forkert husnr.' },
        ],
      },
      expect.any(Function),
    );
    expect(result.application.status).toBe(Status.ChangeRequired);
  });

  it('sends as the demo caseworker until a caseworker is configured', async () => {
    caseWorkers.resolveDemoActor.mockImplementation(() => {
      throw new ServiceUnavailableException();
    });
    lockApplication(application);

    await service.send({
      applicationId,
      comments: [{ category: 'title', message: 'Uklar titel.' }],
    });

    expect(repository.send).toHaveBeenCalledWith(
      expect.objectContaining({ employeeNumber: 'DEMO001' }),
      expect.any(Function),
    );
  });

  it('sends nothing in production without a caseworker', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const error = new ServiceUnavailableException();
    caseWorkers.resolveDemoActor.mockImplementation(() => {
      throw error;
    });

    await expect(
      service.send({
        applicationId,
        comments: [{ category: 'title', message: 'Uklar titel.' }],
      }),
    ).rejects.toBe(error);
    expect(repository.send).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it('rejects feedback when the application is not under review', async () => {
    lockApplication({ ...application, status: Status.Approved });
    await expect(
      service.send({
        applicationId,
        comments: [{ category: 'title', message: 'Uklar titel.' }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects a comment on an item from another application', async () => {
    lockApplication(application);
    await expect(
      service.send({
        applicationId,
        comments: [{ category: 'areas', itemId: 'area-2', message: 'Hej' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('translates a missing application but not other errors', async () => {
    repository.getSubmittedApplication.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Not found', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.findByApplication(applicationId),
    ).rejects.toBeInstanceOf(NotFoundException);

    const error = new Error('Connection lost');
    repository.getSubmittedApplication.mockRejectedValueOnce(error);
    await expect(service.findByApplication(applicationId)).rejects.toBe(error);
  });
});
