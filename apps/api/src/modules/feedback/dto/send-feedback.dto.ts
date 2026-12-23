import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsObject,
  IsString,
  ValidateNested,
} from 'class-validator';
import { FeedbackCommentDto } from './feedback-comment.dto.js';

/** Sends all comments on an application in a single request. */
export class SendFeedbackDto {
  @ApiProperty({
    description: 'Case number of the application the comments belong to.',
    example: '3f2b8c1e-9d4a-4b7e-8a61-2c5d0e9f7a13',
  })
  @IsString()
  @IsNotEmpty()
  applicationId: string;

  @ApiProperty({ minItems: 1, type: () => [FeedbackCommentDto] })
  @IsArray()
  @ArrayMinSize(1)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => FeedbackCommentDto)
  comments: FeedbackCommentDto[];
}
