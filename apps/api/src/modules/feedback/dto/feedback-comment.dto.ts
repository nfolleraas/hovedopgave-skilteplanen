import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  type FeedbackCategory,
  feedbackCategories,
} from '../rules/feedback-rules.js';

/** One comment on a part of an application. */
export class FeedbackCommentDto {
  @ApiProperty({
    description: 'The part of the application the comment is about.',
    enum: feedbackCategories,
  })
  @IsIn(feedbackCategories)
  category: FeedbackCategory;

  @ApiPropertyOptional({
    description:
      'ID of the commented area, material or actor. Leave it out to comment ' +
      'on the whole category.',
    nullable: true,
    type: String,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  itemId?: string | null;

  @ApiProperty({
    example: 'Husnumrene passer ikke til strækningen.',
    maxLength: 3000,
  })
  @IsString()
  @Matches(/\S/, { message: 'message should not be blank' })
  @MaxLength(3000)
  message: string;
}
