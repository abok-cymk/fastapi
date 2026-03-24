<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

Phone Repair Booking API v1 built with NestJS + Prisma + PostgreSQL.

Implemented modules:

- auth (cookie-based access/refresh with rotation)
- onboarding
- devices
- bookings (idempotency + overlap checks)
- maintenance cleanup (DB TTL-style cleanup job)
- health

## Requirements

- Node.js 20+
- pnpm
- PostgreSQL 16+ (local, Docker, or managed)

## Quick Start

1. Install dependencies.

```bash
pnpm install
```

2. Copy env file and update secrets.

```bash
copy .env.example .env
```

3. Ensure DATABASE_URL is set in .env.

Example:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/phone_repair?schema=public
```

4. Generate Prisma client and run migrations.

```bash
pnpm prisma:generate
pnpm prisma:migrate
```

5. Start development server.

```bash
pnpm start:dev
```

API base URL: http://localhost:3000/api/v1

## PostgreSQL via Docker (recommended)

From repository root, run:

```bash
docker compose up -d
```

This uses [docker-compose.yml](../docker-compose.yml).

## PostgreSQL via WSL (optional)

If you prefer a native WSL PostgreSQL install:

1. Install PostgreSQL in WSL.
2. Start the service in WSL.
3. Create database and user matching your DATABASE_URL.
4. Keep port 5432 reachable from Windows (WSL2 localhost forwarding usually handles this automatically).

Then run Prisma generate + migrate from Windows in this server folder.

## Useful Scripts

```bash
pnpm build
pnpm test
pnpm test:e2e
pnpm prisma:generate
pnpm prisma:migrate
pnpm prisma:studio
```

## Manual Smoke Test

After backend is running:

1. Register user via POST /api/v1/auth/register
2. Login via POST /api/v1/auth/login
3. Start onboarding via POST /api/v1/onboarding/start
4. Save profile via PATCH /api/v1/onboarding/profile
5. Add device via POST /api/v1/devices
6. Create booking via POST /api/v1/bookings with Idempotency-Key header
7. Cancel booking via PATCH /api/v1/bookings/:id/status

## Notes

- Cookies are used for auth. Frontend requests must use credentials include.
- CleanupService deletes expired auth sessions and idempotency rows every 30 minutes.
