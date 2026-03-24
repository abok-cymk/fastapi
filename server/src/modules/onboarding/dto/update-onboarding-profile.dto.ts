import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateOnboardingProfileDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  fullName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  phone?: string;
}
