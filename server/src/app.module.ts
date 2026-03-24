import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { UsersModule } from './modules/users/users.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { DevicesModule } from './modules/devices/devices.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { DatabaseModule } from './database/database.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ScheduleModule.forRoot(),

    DatabaseModule,
    MaintenanceModule,
    HealthModule,
    UsersModule,
    DevicesModule,
    AuthModule,
    BookingsModule,
    OnboardingModule,
  ],
})
export class AppModule {}
