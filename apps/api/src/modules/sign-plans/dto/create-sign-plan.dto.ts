import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, Matches } from 'class-validator';
import {
  DocumentType,
  SignPlanType,
} from '../../../generated/prisma/client.js';

export class CreateSignPlanDto {
  @ApiProperty()
  @IsString()
  @Matches(/\S/)
  name!: string;

  @ApiProperty({
    enum: DocumentType,
    default: DocumentType.SignPlan,
  })
  @IsEnum(DocumentType)
  documentType: DocumentType = DocumentType.SignPlan;

  @ApiProperty({ enum: SignPlanType })
  @IsEnum(SignPlanType)
  signPlanType!: SignPlanType;

  @ApiProperty({ nullable: true, required: false })
  @IsOptional()
  @IsString()
  group?: string;

  @ApiProperty({ nullable: true, required: false })
  @IsOptional()
  @IsString()
  plan?: string;

  @ApiProperty()
  @IsString()
  @Matches(/\S/)
  applicationId!: string;
}
