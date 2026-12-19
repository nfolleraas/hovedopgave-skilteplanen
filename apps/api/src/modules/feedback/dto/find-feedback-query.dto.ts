import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

/** Query for reading one application and its feedback. */
export class FindFeedbackQueryDto {
  @ApiProperty({
    description: 'Case number of the application.',
    example: '3f2b8c1e-9d4a-4b7e-8a61-2c5d0e9f7a13',
  })
  @IsString()
  @IsNotEmpty()
  applicationId: string;
}
