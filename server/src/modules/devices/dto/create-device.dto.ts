import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateDeviceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  brand!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  model!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  issueType!: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}
