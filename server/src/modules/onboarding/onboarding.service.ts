import { Injectable } from '@nestjs/common';
import { DevicesService } from '../devices/devices.service';
import { UsersService } from '../users/users.service';
import { UpdateOnboardingProfileDto } from './dto/update-onboarding-profile.dto';

@Injectable()
export class OnboardingService {
  constructor(
    private readonly usersService: UsersService,
    private readonly devicesService: DevicesService,
  ) {}

  async getState(userId: string) {
    const user = await this.usersService.findById(userId);
    const devices = await this.devicesService.listForUser(userId);

    return {
      onboardingStep: user.onboardingStep,
      onboardingCompleted: user.onboardingCompleted,
      profile: {
        fullName: user.fullName,
        phone: user.phone,
      },
      devices,
    };
  }

  async start(userId: string) {
    const user = await this.usersService.updateProfile(userId, {
      onboardingStep: 1,
    });
    return {
      message: 'Onboarding started',
      onboardingStep: user.onboardingStep,
    };
  }

  async updateProfile(userId: string, dto: UpdateOnboardingProfileDto) {
    const user = await this.usersService.updateProfile(userId, {
      ...dto,
      onboardingStep: 2,
    });

    return {
      message: 'Profile saved',
      onboardingStep: user.onboardingStep,
      profile: {
        fullName: user.fullName,
        phone: user.phone,
      },
    };
  }

  async complete(userId: string) {
    const user = await this.usersService.markOnboardingComplete(userId);
    return {
      message: 'Onboarding completed',
      onboardingStep: user.onboardingStep,
      onboardingCompleted: user.onboardingCompleted,
    };
  }
}
