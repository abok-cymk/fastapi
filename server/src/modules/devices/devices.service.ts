import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateDeviceDto } from './dto/create-device.dto';
import { PrismaService } from '../../database/prisma.service';

export type DeviceRecord = {
  id: string;
  userId: string;
  brand: string;
  model: string;
  issueType: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async createForUser(
    userId: string,
    dto: CreateDeviceDto,
  ): Promise<DeviceRecord> {
    const device = await this.prisma.device.create({
      data: {
        userId,
        brand: dto.brand,
        model: dto.model,
        issueType: dto.issueType,
        notes: dto.notes,
      },
    });

    return this.toRecord(device);
  }

  async listForUser(userId: string): Promise<DeviceRecord[]> {
    const devices = await this.prisma.device.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return devices.map((device) => this.toRecord(device));
  }

  async getOwnedDevice(
    userId: string,
    deviceId: string,
  ): Promise<DeviceRecord> {
    const device = await this.prisma.device.findFirst({
      where: {
        id: deviceId,
        userId,
      },
    });

    if (!device || device.userId !== userId) {
      throw new NotFoundException('Device not found');
    }

    return this.toRecord(device);
  }

  async getById(deviceId: string): Promise<DeviceRecord> {
    const device = await this.prisma.device.findUnique({
      where: {
        id: deviceId,
      },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    return this.toRecord(device);
  }

  private toRecord(device: {
    id: string;
    userId: string;
    brand: string;
    model: string;
    issueType: string;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): DeviceRecord {
    return {
      id: device.id,
      userId: device.userId,
      brand: device.brand,
      model: device.model,
      issueType: device.issueType,
      notes: device.notes ?? undefined,
      createdAt: device.createdAt,
      updatedAt: device.updatedAt,
    };
  }
}
