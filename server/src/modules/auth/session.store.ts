import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../database/prisma.service';

export type SessionRecord = {
  id: string;
  userId: string;
  tokenFamilyId: string;
  refreshJti: string;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt?: Date;
  replacedBySessionId?: string;
  createdAt: Date;
};

@Injectable()
export class SessionStore {
  constructor(private readonly prisma: PrismaService) {}

  async create(payload: {
    id?: string;
    userId: string;
    tokenFamilyId?: string;
    refreshJti: string;
    refreshTokenHash: string;
    expiresAt: Date;
  }): Promise<SessionRecord> {
    const session = await this.prisma.authSession.create({
      data: {
        id: payload.id ?? randomUUID(),
        userId: payload.userId,
        tokenFamilyId: payload.tokenFamilyId ?? randomUUID(),
        refreshJti: payload.refreshJti,
        refreshTokenHash: payload.refreshTokenHash,
        expiresAt: payload.expiresAt,
      },
    });

    return this.toRecord(session);
  }

  async getById(id: string): Promise<SessionRecord | undefined> {
    const session = await this.prisma.authSession.findUnique({
      where: { id },
    });

    if (!session) {
      return undefined;
    }

    return this.toRecord(session);
  }

  async revoke(sessionId: string, replacedBySessionId?: string): Promise<void> {
    const session = await this.prisma.authSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return;
    }

    await this.prisma.authSession.update({
      where: { id: sessionId },
      data: {
        revokedAt: new Date(),
        replacedBySessionId,
      },
    });
  }

  async revokeFamily(tokenFamilyId: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: {
        tokenFamilyId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async revokeUserSessions(userId: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  private toRecord(session: {
    id: string;
    userId: string;
    tokenFamilyId: string;
    refreshJti: string;
    refreshTokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedBySessionId: string | null;
    createdAt: Date;
  }): SessionRecord {
    return {
      id: session.id,
      userId: session.userId,
      tokenFamilyId: session.tokenFamilyId,
      refreshJti: session.refreshJti,
      refreshTokenHash: session.refreshTokenHash,
      expiresAt: session.expiresAt,
      revokedAt: session.revokedAt ?? undefined,
      replacedBySessionId: session.replacedBySessionId ?? undefined,
      createdAt: session.createdAt,
    };
  }
}
