import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/types/auth-user.type';
import { BookingsService } from './bookings.service';
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { ListBookingsDto } from './dto/list-bookings.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto';

@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  create(
    @Req() req: { user: AuthUser },
    @Body() dto: CreateBookingDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.bookingsService.createBooking(
      req.user.sub,
      dto,
      idempotencyKey,
    );
  }

  @Get()
  list(@Req() req: { user: AuthUser }, @Query() query: ListBookingsDto) {
    return this.bookingsService.listBookings(
      req.user.sub,
      req.user.role,
      query,
    );
  }

  @Get('availability/check')
  checkAvailability(
    @Req() req: { user: AuthUser },
    @Query() dto: CheckAvailabilityDto,
  ) {
    return this.bookingsService.checkAvailability(
      req.user.sub,
      req.user.role,
      dto,
    );
  }

  @Get(':bookingId')
  get(@Req() req: { user: AuthUser }, @Param('bookingId') bookingId: string) {
    return this.bookingsService.getBooking(
      req.user.sub,
      req.user.role,
      bookingId,
    );
  }

  @Patch(':bookingId/status')
  updateStatus(
    @Req() req: { user: AuthUser },
    @Param('bookingId') bookingId: string,
    @Body() dto: UpdateBookingStatusDto,
  ) {
    return this.bookingsService.updateStatus(
      req.user.sub,
      req.user.role,
      bookingId,
      dto.status,
    );
  }
}
