import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { SendFeedbackDto } from './dto/send-feedback.dto.js';
import { FeedbackController } from './feedback.controller.js';
import { FeedbackService } from './feedback.service.js';

const applicationId = 'APP-1';
const comment = { category: 'title', message: 'Uklar titel.' };

describe('FeedbackController', () => {
  const service = {
    findApplications: vi.fn(),
    findByApplication: vi.fn(),
    send: vi.fn(),
  };
  let controller: FeedbackController;

  beforeEach(async () => {
    vi.resetAllMocks();
    const module = await Test.createTestingModule({
      controllers: [FeedbackController],
      providers: [{ provide: FeedbackService, useValue: service }],
    }).compile();
    controller = module.get(FeedbackController);
  });

  /**
   * Validates a request body as the global pipe does.
   * @param comments - The comments in the request body
   * @returns The validated body
   */
  function validate(comments: unknown): Promise<SendFeedbackDto> {
    return createApiValidationPipe().transform(
      { applicationId, comments },
      { type: 'body', metatype: SendFeedbackDto },
    );
  }

  it('lists applications, reads one, and sends feedback', async () => {
    const dto = await validate([comment]);
    service.findApplications.mockResolvedValue(['list']);
    service.findByApplication.mockResolvedValue('one');
    service.send.mockResolvedValue('sent');

    await expect(controller.findApplications()).resolves.toEqual(['list']);
    await expect(controller.findByApplication({ applicationId })).resolves.toBe(
      'one',
    );
    expect(service.findByApplication).toHaveBeenCalledExactlyOnceWith(
      applicationId,
    );
    await expect(controller.send(dto)).resolves.toBe('sent');
    expect(service.send).toHaveBeenCalledExactlyOnceWith(dto);
  });

  it('accepts a message of 3000 characters', async () => {
    await expect(
      validate([{ ...comment, message: 'a'.repeat(3000) }]),
    ).resolves.toBeInstanceOf(SendFeedbackDto);
  });

  it.each([
    ['no comments', []],
    ['a blank message', [{ ...comment, message: ' \n ' }]],
    ['a too long message', [{ ...comment, message: 'a'.repeat(3001) }]],
    ['an unknown category', [{ ...comment, category: 'contacts' }]],
    ['a missing category', [{ message: 'Uklar titel.' }]],
    ['a nested array as a comment', [[]]],
  ])('rejects %s', async (_name, comments) => {
    await expect(validate(comments)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
