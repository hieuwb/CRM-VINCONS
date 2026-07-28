import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { IntegrationsModule } from '../integrations/integrations.module';
import { MarketingController } from './marketing.controller';
import { MarketingService } from './marketing.service';

@Module({
  imports: [ConfigModule, JwtModule.register({}), IntegrationsModule],
  controllers: [MarketingController],
  providers: [MarketingService],
})
export class MarketingModule {}
