import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatusType, Prisma } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { createHash } from 'crypto';
import { Role } from '../../common/roles.enum';
import { PrismaService } from '../../database/prisma.service';
import { DevicesService } from '../devices/devices.service';
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { ListBookingsDto } from './dto/list-bookings.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingStatus } from './types/booking-status.enum';

type BookingRecord = {
  id: string;
  userId: string;
  deviceId: string;
  slotStart: Date;
  slotEnd: Date;
  issueSummary: string;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class BookingsService {
  constructor(
    private readonly devicesService: DevicesService,
    private readonly prisma: PrismaService,
  ) {}

  async createBooking(
    userId: string,
    dto: CreateBookingDto,
    idempotencyKey?: string,
  ): Promise<BookingRecord> {
    await this.devicesService.getOwnedDevice(userId, dto.deviceId);

    const slotStart = new Date(dto.slotStart);
    const slotEnd = new Date(dto.slotEnd);

    if (slotEnd <= slotStart) {
      throw new BadRequestException('slotEnd must be after slotStart');
    }

    const requestHash = this.hashRequest(dto);

    if (idempotencyKey) {
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: {
          userId_key: {
            userId,
            key: idempotencyKey,
          },
        },
      });

      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new ConflictException(
            'Idempotency key already used with a different payload',
          );
        }

        return existing.responseBody as unknown as BookingRecord;
      }
    }

    try {
      const booking = await this.prisma.$transaction(
        async (tx) => {
          const overlapping = await tx.booking.findFirst({
            where: {
              deviceId: dto.deviceId,
              status: {
                in: [
                  BookingStatusType.PENDING,
                  BookingStatusType.CONFIRMED,
                  BookingStatusType.IN_PROGRESS,
                ],
              },
              slotStart: {
                lt: slotEnd,
              },
              slotEnd: {
                gt: slotStart,
              },
            },
          });

          if (overlapping) {
            throw new ConflictException(
              'Selected slot is already booked for this device',
            );
          }

          const created = await tx.booking.create({
            data: {
              userId,
              deviceId: dto.deviceId,
              slotStart,
              slotEnd,
              issueSummary: dto.issueSummary,
              status: BookingStatusType.PENDING,
            },
          });

          const bookingRecord = this.toBookingRecord(created);

          if (idempotencyKey) {
            await tx.idempotencyKey.create({
              data: {
                userId,
                key: idempotencyKey,
                requestHash,
                responseCode: 201,
                responseBody: bookingRecord as unknown as Prisma.JsonObject,
                expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
              },
            });
          }

          return bookingRecord;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      return booking;
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Duplicate request or booking conflict');
      }

      throw error;
    }
  }

  async listBookings(userId: string, role: Role, query: ListBookingsDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const fromDate = query.from ? new Date(query.from) : undefined;
    const toDate = query.to ? new Date(query.to) : undefined;

    if (fromDate && toDate && fromDate > toDate) {
      throw new BadRequestException('from must be before or equal to to');
    }

    const where: Prisma.BookingWhereInput = {
      ...(role === Role.ADMIN ? {} : { userId }),
      ...(query.status ? { status: this.toDbStatus(query.status) } : {}),
      ...(query.from || query.to
        ? {
            slotStart: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        orderBy: {
          createdAt: 'desc',
        },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map((booking) => this.toBookingRecord(booking)),
      total,
      page,
      pageSize,
    };
  }

  async getBooking(
    userId: string,
    role: Role,
    bookingId: string,
  ): Promise<BookingRecord> {
    const booking = await this.prisma.booking.findUnique({
      where: {
        id: bookingId,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (role !== Role.ADMIN && booking.userId !== userId) {
      throw new NotFoundException('Booking not found');
    }

    return this.toBookingRecord(booking);
  }

  async updateStatus(
    userId: string,
    role: Role,
    bookingId: string,
    status: BookingStatus,
  ): Promise<BookingRecord> {
    const booking = await this.getBooking(userId, role, bookingId);

    if (role !== Role.ADMIN && status !== BookingStatus.CANCELLED) {
      throw new BadRequestException('Customers can only cancel their bookings');
    }

    if (!this.isTransitionAllowed(booking.status, status)) {
      throw new BadRequestException(
        `Cannot move booking from ${booking.status} to ${status}`,
      );
    }

    const updated = await this.prisma.booking.update({
      where: {
        id: bookingId,
      },
      data: {
        status: this.toDbStatus(status),
      },
    });

    return this.toBookingRecord(updated);
  }

  async checkAvailability(
    userId: string,
    role: Role,
    dto: CheckAvailabilityDto,
  ) {
    const slotStart = new Date(dto.slotStart);
    const slotEnd = new Date(dto.slotEnd);

    if (slotEnd <= slotStart) {
      throw new BadRequestException('slotEnd must be after slotStart');
    }

    if (role === Role.ADMIN) {
      await this.devicesService.getById(dto.deviceId);
    } else {
      await this.devicesService.getOwnedDevice(userId, dto.deviceId);
    }

    const conflicts = await this.prisma.booking.findMany({
      where: {
        deviceId: dto.deviceId,
        status: {
          in: [
            BookingStatusType.PENDING,
            BookingStatusType.CONFIRMED,
            BookingStatusType.IN_PROGRESS,
          ],
        },
        slotStart: {
          lt: slotEnd,
        },
        slotEnd: {
          gt: slotStart,
        },
      },
      orderBy: {
        slotStart: 'asc',
      },
    });

    return {
      available: conflicts.length === 0,
      requestedSlot: {
        slotStart,
        slotEnd,
      },
      conflicts: conflicts.map((booking) => ({
        id: booking.id,
        slotStart: booking.slotStart,
        slotEnd: booking.slotEnd,
        status: this.fromDbStatus(booking.status),
      })),
    };
  }

  private isTransitionAllowed(from: BookingStatus, to: BookingStatus): boolean {
    const transitions: Record<BookingStatus, BookingStatus[]> = {
      [BookingStatus.PENDING]: [
        BookingStatus.CONFIRMED,
        BookingStatus.CANCELLED,
      ],
      [BookingStatus.CONFIRMED]: [
        BookingStatus.IN_PROGRESS,
        BookingStatus.CANCELLED,
      ],
      [BookingStatus.IN_PROGRESS]: [
        BookingStatus.COMPLETED,
        BookingStatus.CANCELLED,
      ],
      [BookingStatus.COMPLETED]: [],
      [BookingStatus.CANCELLED]: [],
    };

    return transitions[from].includes(to);
  }

  private hashRequest(payload: CreateBookingDto): string {
    const stable = JSON.stringify({
      deviceId: payload.deviceId,
      slotStart: payload.slotStart,
      slotEnd: payload.slotEnd,
      issueSummary: payload.issueSummary,
    });

    return createHash('sha256').update(stable).digest('hex');
  }

  private toDbStatus(status: BookingStatus): BookingStatusType {
    const map: Record<BookingStatus, BookingStatusType> = {
      [BookingStatus.PENDING]: BookingStatusType.PENDING,
      [BookingStatus.CONFIRMED]: BookingStatusType.CONFIRMED,
      [BookingStatus.IN_PROGRESS]: BookingStatusType.IN_PROGRESS,
      [BookingStatus.COMPLETED]: BookingStatusType.COMPLETED,
      [BookingStatus.CANCELLED]: BookingStatusType.CANCELLED,
    };

    return map[status];
  }

  private fromDbStatus(status: BookingStatusType): BookingStatus {
    const map: Record<BookingStatusType, BookingStatus> = {
      [BookingStatusType.PENDING]: BookingStatus.PENDING,
      [BookingStatusType.CONFIRMED]: BookingStatus.CONFIRMED,
      [BookingStatusType.IN_PROGRESS]: BookingStatus.IN_PROGRESS,
      [BookingStatusType.COMPLETED]: BookingStatus.COMPLETED,
      [BookingStatusType.CANCELLED]: BookingStatus.CANCELLED,
    };

    return map[status];
  }

  private toBookingRecord(booking: {
    id: string;
    userId: string;
    deviceId: string;
    slotStart: Date;
    slotEnd: Date;
    issueSummary: string;
    status: BookingStatusType;
    createdAt: Date;
    updatedAt: Date;
  }): BookingRecord {
    return {
      id: booking.id,
      userId: booking.userId,
      deviceId: booking.deviceId,
      slotStart: booking.slotStart,
      slotEnd: booking.slotEnd,
      issueSummary: booking.issueSummary,
      status: this.fromDbStatus(booking.status),
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    };
  }
}
