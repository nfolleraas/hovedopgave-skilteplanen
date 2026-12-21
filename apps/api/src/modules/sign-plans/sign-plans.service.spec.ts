import { Test, TestingModule } from '@nestjs/testing';
import { createAuthorizationMock } from '../../../test/fixtures/authorization.js';
import { R2Service } from '../r2/r2.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { SignPlansRepository } from './sign-plans.repository.js';
import { SignPlansService } from './sign-plans.service.js';

describe('SignPlansService', () => {
  let service: SignPlansService;
  let repository: {
    add: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    repository = {
      add: vi.fn(),
      get: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: AuthorizationService, useValue: createAuthorizationMock() },
        SignPlansService,
        { provide: SignPlansRepository, useValue: repository },
        {
          provide: R2Service,
          useValue: { delete: vi.fn(), upload: vi.fn() },
        },
      ],
    }).compile();

    service = module.get<SignPlansService>(SignPlansService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('gets a sign plan by document uuid', async () => {
    const signPlan = {
      documentId: 'document-1',
      document: { uuid: 'document-1', url: '/api/documents/document-1/file' },
    };
    repository.get.mockResolvedValue(signPlan);

    await expect(service.findOne('document-1')).resolves.toEqual(signPlan);
    expect(repository.get).toHaveBeenCalledWith('document-1');
  });
});
