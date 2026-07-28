import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { RequestUser } from '../../common/request-user';
import { CskhService } from './cskh.service';

class FacebookConfigDto {
  @IsOptional()
  pages?: any[];

  @IsOptional()
  @IsString()
  pageId?: string;

  @IsOptional()
  @IsString()
  token?: string;

  @IsOptional()
  @IsString()
  name?: string;
}

class AiConfigDto {
  @IsString()
  provider!: string;

  @IsString()
  apiKey!: string;

  @IsOptional()
  @IsString()
  model?: string;
}

class UpdateConversationDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsBoolean()
  needsHuman?: boolean;

  @IsOptional()
  @IsString()
  difficultReason?: string;

  @IsOptional()
  @IsBoolean()
  assignToMe?: boolean;
}

class ReplyDto {
  @IsString()
  text!: string;
}

@Controller('cskh')
export class CskhController {
  constructor(
    private readonly cskh: CskhService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private async currentUser(authorization: string): Promise<RequestUser> {
    const token = String(authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new UnauthorizedException('Vui long dang nhap.');
    try {
      return await this.jwt.verifyAsync(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Phien dang nhap da het han. Dang thu lam moi phien.');
    }
  }

  @Post('facebook/config')
  async saveFacebookConfig(@Headers('authorization') authorization: string, @Body() body: FacebookConfigDto) {
    return this.cskh.saveFacebookConfig(await this.currentUser(authorization), body);
  }

  @Post('facebook/pull')
  async pullFacebook(@Headers('authorization') authorization: string) {
    return this.cskh.pullFacebook(await this.currentUser(authorization));
  }

  @Post('ai/config')
  async saveAiConfig(@Headers('authorization') authorization: string, @Body() body: AiConfigDto) {
    return this.cskh.saveAiConfig(await this.currentUser(authorization), body);
  }

  @Get('ai/status')
  async aiStatus(@Headers('authorization') authorization: string) {
    return this.cskh.aiStatus(await this.currentUser(authorization));
  }

  @Get('conversations')
  async conversations(@Headers('authorization') authorization: string, @Query('status') status?: string) {
    return this.cskh.listConversations(await this.currentUser(authorization), status);
  }

  @Get('conversations/:id/messages')
  async messages(@Headers('authorization') authorization: string, @Param('id') id: string) {
    return this.cskh.messages(await this.currentUser(authorization), id);
  }

  @Patch('conversations/:id')
  async updateConversation(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: UpdateConversationDto,
  ) {
    return this.cskh.updateConversation(await this.currentUser(authorization), id, body);
  }

  @Post('conversations/:id/reply')
  async reply(@Headers('authorization') authorization: string, @Param('id') id: string, @Body() body: ReplyDto) {
    return this.cskh.reply(await this.currentUser(authorization), id, body.text);
  }

  @Get('facebook/webhook')
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    return this.cskh.verifyWebhook(mode, token, challenge);
  }

  @Post('facebook/webhook')
  receiveWebhook(@Body() body: any) {
    return this.cskh.receiveWebhook(body);
  }
}
