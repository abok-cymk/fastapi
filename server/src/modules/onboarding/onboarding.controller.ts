import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/types/auth-user.type';
import { UpdateOnboardingProfileDto } from './dto/update-onboarding-profile.dto';
import { OnboardingService } from './onboarding.service';

@Controller('onboarding')
@UseGuards(JwtAuthGuard)
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Post('start')
  start(@Req() req: { user: AuthUser }) {
    return this.onboardingService.start(req.user.sub);
  }

  @Get('state')
  getState(@Req() req: { user: AuthUser }) {
    return this.onboardingService.getState(req.user.sub);
  }

  @Patch('profile')
  updateProfile(
    @Req() req: { user: AuthUser },
    @Body() dto: UpdateOnboardingProfileDto,
  ) {
    return this.onboardingService.updateProfile(req.user.sub, dto);
  }

  @Post('complete')
  complete(@Req() req: { user: AuthUser }) {
    return this.onboardingService.complete(req.user.sub);
  }
}
