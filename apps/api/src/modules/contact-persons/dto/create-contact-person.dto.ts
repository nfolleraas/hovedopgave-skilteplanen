import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Availability } from '../../../generated/prisma/enums.js';

/**
 * Contact person fields shared by create and update. The DTO only checks
 * types and lengths. The formats, and whether availability can be chosen for
 * the application type (UC-031 A1), are checked once in
 * `rules/contact-person-rules.ts`, so every invalid field is reported as
 * `CONTACT_PERSON_INVALID` with `invalidFields`.
 */
export class ContactPersonFieldsDto {
  @ApiProperty({ example: 'Jens Jensen', maxLength: 200 })
  @IsString()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({
    description:
      'Chosen for excavation permits. Road use applications always use Day, ' +
      'so the field is not sent for them (UC-031 A1).',
    enum: Availability,
    enumName: 'Availability',
    nullable: true,
  })
  @IsOptional()
  @IsEnum(Availability)
  availability?: Availability | null;

  @ApiProperty({
    description: 'Danish phone number (8 digits).',
    example: '12345678',
    pattern: '^\\d{8}$',
  })
  @IsString()
  phoneNumber: string;

  @ApiProperty({ example: 'jens@example.com', maxLength: 254 })
  @IsString()
  @MaxLength(254)
  email: string;
}

export class CreateContactPersonDto extends ContactPersonFieldsDto {
  @ApiProperty({
    description:
      'Case number of the application the contact person belongs to.',
    example: '3f2b8c1e-9d4a-4b7e-8a61-2c5d0e9f7a13',
    format: 'uuid',
  })
  @IsUUID()
  applicationId: string;

  @ApiProperty({
    description:
      'The actor on the application that the contact person belongs to. ' +
      'An actor can have several contact persons.',
  })
  @IsString()
  @IsNotEmpty()
  actorId: string;
}
