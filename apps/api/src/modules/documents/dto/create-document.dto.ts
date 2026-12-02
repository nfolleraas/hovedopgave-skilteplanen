import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Matches } from 'class-validator';
import { DocumentType } from '../../../generated/prisma/client.js';

export class CreateDocumentDto {
  @ApiProperty()
  @IsString()
  @Matches(/\S/)
  name!: string;

  @ApiProperty({
    enum: DocumentType,
    default: DocumentType.Other,
    required: true,
  })
  @IsEnum(DocumentType)
  documentType: DocumentType = DocumentType.Other;

  @ApiProperty()
  @IsString()
  @Matches(/\S/)
  applicationId!: string;
}
