import { Controller, Get } from '@nestjs/common';
import { Public } from '../security/decorators/public.decorator.js';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Reports whether the API and its database connection are healthy.
   * @returns The API health status
   */
  @Public()
  @Get()
  async getHealth(): Promise<string> {
    return await this.healthService.getHealth();
  }
}
