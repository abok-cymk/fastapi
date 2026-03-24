import { IsEnum } from 'class-validator';
import { BookingStatus } from '../types/booking-status.enum';

export class UpdateBookingStatusDto {
  @IsEnum(BookingStatus)
  status!: BookingStatus;
}
