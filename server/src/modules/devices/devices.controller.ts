import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/types/auth-user.type';
import { CreateDeviceDto } from './dto/create-device.dto';
import { DevicesService } from './devices.service';

@Controller('devices')
@UseGuards(JwtAuthGuard)
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post()
  create(@Req() req: { user: AuthUser }, @Body() dto: CreateDeviceDto) {
    return this.devicesService.createForUser(req.user.sub, dto);
  }

  @Get()
  list(@Req() req: { user: AuthUser }) {
    return this.devicesService.listForUser(req.user.sub);
  }
}
