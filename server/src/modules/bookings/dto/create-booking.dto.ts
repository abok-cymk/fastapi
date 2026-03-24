import {
  IsDateString,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateBookingDto {
  @IsUUID()
  deviceId!: string;

  @IsDateString()
  slotStart!: string;

  @IsDateString()
  slotEnd!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  issueSummary!: string;
}
