import { Status } from '../../generated/prisma/enums.js';
import { ApplicationsController } from './applications.controller.js';
import type { ApplicationsService } from './applications.service.js';

describe('ApplicationsController', () => {
  const service = {
    findSubmitted: vi.fn(),
    findOne: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
  };
  let controller: ApplicationsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new ApplicationsController(
      service as unknown as ApplicationsService,
    );
  });

  it('lists the submitted applications', async () => {
    service.findSubmitted.mockResolvedValue([]);

    await expect(controller.findSubmitted()).resolves.toEqual([]);
  });

  it('loads one application by case number', async () => {
    const details = { caseNumber: 'CASE-1' };
    service.findOne.mockResolvedValue(details);

    await expect(controller.findOne('CASE-1')).resolves.toBe(details);
    expect(service.findOne).toHaveBeenCalledWith('CASE-1');
  });

  it('approves by case number', async () => {
    const result = { caseNumber: 'CASE-1', status: Status.Approved };
    service.approve.mockResolvedValue(result);

    await expect(controller.approve('CASE-1')).resolves.toBe(result);
    expect(service.approve).toHaveBeenCalledWith('CASE-1');
  });

  it('rejects by case number', async () => {
    const result = { caseNumber: 'CASE-1', status: Status.Rejected };
    service.reject.mockResolvedValue(result);

    await expect(controller.reject('CASE-1')).resolves.toBe(result);
    expect(service.reject).toHaveBeenCalledWith('CASE-1');
  });
});
