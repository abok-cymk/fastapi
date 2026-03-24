import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
} from '../../common/auth.constants';
import { Role } from '../../common/roles.enum';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { SessionStore } from './session.store';

type AccessPayload = {
  sub: string;
  role: Role;
  typ: 'access';
};

type RefreshPayload = {
  sub: string;
  sid: string;
  jti: string;
  typ: 'refresh';
};

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly sessionStore: SessionStore,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await argon2.hash(dto.password);
    const user = await this.usersService.createUser({
      email: dto.email.toLowerCase(),
      passwordHash,
      fullName: dto.fullName,
    });

    return this.issueAuthTokens(user.id, user.role);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email.toLowerCase());
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isMatch = await argon2.verify(user.passwordHash, dto.password);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issueAuthTokens(user.id, user.role);
  }

  async refresh(refreshToken: string | undefined) {
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    let payload: RefreshPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshPayload>(
        refreshToken,
        {
          secret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (payload.typ !== 'refresh') {
      throw new UnauthorizedException('Invalid token type');
    }

    const session = await this.sessionStore.getById(payload.sid);
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired');
    }

    const matchesStoredHash = await argon2.verify(
      session.refreshTokenHash,
      refreshToken,
    );

    if (!matchesStoredHash || session.refreshJti !== payload.jti) {
      await this.sessionStore.revokeFamily(session.tokenFamilyId);
      throw new ForbiddenException('Refresh token reuse detected');
    }

    const user = await this.usersService.findById(payload.sub);
    const issued = await this.issueAuthTokens(
      user.id,
      user.role,
      session.tokenFamilyId,
      payload.sid,
    );

    return issued;
  }

  async logout(userId: string): Promise<void> {
    await this.sessionStore.revokeUserSessions(userId);
  }

  async getCurrentUser(userId: string) {
    const user = await this.usersService.findById(userId);
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      phone: user.phone,
      onboardingStep: user.onboardingStep,
      onboardingCompleted: user.onboardingCompleted,
      createdAt: user.createdAt,
    };
  }

  private async issueAuthTokens(
    userId: string,
    role: Role,
    tokenFamilyId?: string,
    replacedSessionId?: string,
  ) {
    const accessPayload: AccessPayload = {
      sub: userId,
      role,
      typ: 'access',
    };

    const refreshJti = randomUUID();
    const sessionId = randomUUID();
    const refreshExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000,
    );

    const refreshPayload: RefreshPayload = {
      sub: userId,
      sid: sessionId,
      jti: refreshJti,
      typ: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret',
        expiresIn: `${ACCESS_TOKEN_TTL_SECONDS}s`,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
        expiresIn: `${REFRESH_TOKEN_TTL_SECONDS}s`,
      }),
    ]);

    const refreshTokenHash = await argon2.hash(refreshToken);
    const finalSession = await this.sessionStore.create({
      id: sessionId,
      userId,
      tokenFamilyId,
      refreshJti,
      refreshTokenHash,
      expiresAt: refreshExpiresAt,
    });

    if (replacedSessionId) {
      await this.sessionStore.revoke(replacedSessionId, finalSession.id);
    }

    return {
      accessToken,
      refreshToken,
      accessTokenExpiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshTokenExpiresIn: REFRESH_TOKEN_TTL_SECONDS,
    };
  }
}
