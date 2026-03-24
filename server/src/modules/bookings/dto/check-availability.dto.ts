import { IsDateString, IsUUID } from 'class-validator';

export class CheckAvailabilityDto {
  @IsUUID()
  deviceId!: string;

  @IsDateString()
  slotStart!: string;

  @IsDateString()
  slotEnd!: string;
}
