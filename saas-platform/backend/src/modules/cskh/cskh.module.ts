import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { IntegrationsModule } from '../integrations/integrations.module';
import { CskhController } from './cskh.controller';
import { CskhService } from './cskh.service';

@Module({
  imports: [ConfigModule, JwtModule.register({}), IntegrationsModule],
  controllers: [CskhController],
  providers: [CskhService],
})
export class CskhModule {}
