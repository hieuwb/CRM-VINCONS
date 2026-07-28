import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenancyModule } from './modules/tenancy/tenancy.module';
import { CandidatesModule } from './modules/candidates/candidates.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { FilesModule } from './modules/files/files.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { UsersModule } from './modules/users/users.module';
import { CskhModule } from './modules/cskh/cskh.module';
import { MarketingModule } from './modules/marketing/marketing.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    TenancyModule,
    CandidatesModule,
    IntegrationsModule,
    FilesModule,
    NotificationsModule,
    UsersModule,
    CskhModule,
    MarketingModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
