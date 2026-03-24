import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DevicesModule } from '../devices/devices.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [JwtModule, DevicesModule],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}
