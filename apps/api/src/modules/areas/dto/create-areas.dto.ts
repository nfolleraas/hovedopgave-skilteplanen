import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { AreaCreateFieldsDto } from './create-area.dto.js';

/** Creates one area per selected road in a single request. */
export class CreateAreasDto {
  @ApiProperty({
    description: 'Case number of the application the areas belong to.',
    example: '3f2b8c1e-9d4a-4b7e-8a61-2c5d0e9f7a13',
  })
  @IsString()
  @IsNotEmpty()
  applicationId: string;

  @ApiProperty({ minItems: 1, type: () => [AreaCreateFieldsDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AreaCreateFieldsDto)
  areas: AreaCreateFieldsDto[];
}
