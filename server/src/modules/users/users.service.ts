import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Role } from '../../common/roles.enum';
import { PrismaService } from '../../database/prisma.service';

export type UserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  role: Role;
  fullName?: string;
  phone?: string;
  onboardingStep: number;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<UserRecord | undefined> {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return undefined;
    }

    return this.toUserRecord(user);
  }

  async findById(id: string): Promise<UserRecord> {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.toUserRecord(user);
  }

  async createUser(payload: {
    email: string;
    passwordHash: string;
    role?: Role;
    fullName?: string;
  }): Promise<UserRecord> {
    const existing = await this.findByEmail(payload.email);
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    const user = await this.prisma.user.create({
      data: {
        email: payload.email,
        passwordHash: payload.passwordHash,
        role: this.toDbRole(payload.role ?? Role.CUSTOMER),
        fullName: payload.fullName,
      },
    });

    return this.toUserRecord(user);
  }

  async updateProfile(
    userId: string,
    updates: { fullName?: string; phone?: string; onboardingStep?: number },
  ): Promise<UserRecord> {
    await this.findById(userId);

    const nextUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: updates.fullName,
        phone: updates.phone,
        onboardingStep: updates.onboardingStep,
      },
    });

    return this.toUserRecord(nextUser);
  }

  async markOnboardingComplete(userId: string): Promise<UserRecord> {
    await this.findById(userId);

    const nextUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        onboardingCompleted: true,
        onboardingStep: 3,
      },
    });

    return this.toUserRecord(nextUser);
  }

  private toDbRole(role: Role): UserRole {
    return role === Role.ADMIN ? UserRole.ADMIN : UserRole.CUSTOMER;
  }

  private toRole(dbRole: UserRole): Role {
    return dbRole === UserRole.ADMIN ? Role.ADMIN : Role.CUSTOMER;
  }

  private toUserRecord(user: {
    id: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    fullName: string | null;
    phone: string | null;
    onboardingStep: number;
    onboardingCompleted: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): UserRecord {
    return {
      id: user.id,
      email: user.email,
      passwordHash: user.passwordHash,
      role: this.toRole(user.role),
      fullName: user.fullName ?? undefined,
      phone: user.phone ?? undefined,
      onboardingStep: user.onboardingStep,
      onboardingCompleted: user.onboardingCompleted,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
