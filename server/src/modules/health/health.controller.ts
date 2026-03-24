import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  getHealth() {
    return {
      status: 'ok',
      service: 'phone-repair-booking-api',
      version: 'v1',
      timestamp: new Date().toISOString(),
    };
  }
}
