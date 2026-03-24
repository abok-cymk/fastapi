import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_30_MINUTES)
  async purgeExpiredRecords() {
    const now = new Date();
    const oldRevokedSessions = new Date(
      now.getTime() - 1000 * 60 * 60 * 24 * 30,
    );

    const [expiredSessions, staleRevokedSessions, expiredIdempotency] =
      await Promise.all([
        this.prisma.authSession.deleteMany({
          where: {
            expiresAt: {
              lt: now,
            },
          },
        }),
        this.prisma.authSession.deleteMany({
          where: {
            revokedAt: {
              lt: oldRevokedSessions,
            },
          },
        }),
        this.prisma.idempotencyKey.deleteMany({
          where: {
            expiresAt: {
              lt: now,
            },
          },
        }),
      ]);

    const totalDeleted =
      expiredSessions.count +
      staleRevokedSessions.count +
      expiredIdempotency.count;

    if (totalDeleted > 0) {
      this.logger.log(
        `Cleanup deleted ${totalDeleted} rows (sessions/idempotency).`,
      );
    }
  }
}
