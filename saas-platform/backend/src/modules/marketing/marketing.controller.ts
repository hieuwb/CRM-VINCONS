import { Body, Controller, Get, Headers, Param, Patch, Post, Query, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { RequestUser } from '../../common/request-user';
import { MarketingService } from './marketing.service';

class CreatePostDto {
  @IsString()
  pageId!: string;

  @IsOptional()
  @IsString()
  pageName?: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsString()
  scheduledAt?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

class UpdatePostDto {
  @IsOptional()
  @IsString()
  pageId?: string;

  @IsOptional()
  @IsString()
  pageName?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsString()
  scheduledAt?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

class CreateCampaignDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  postId?: string;

  @IsOptional()
  @IsString()
  objective?: string;

  @IsOptional()
  @IsString()
  adAccountId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  dailyBudget?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalBudget?: number;

  @IsOptional()
  @IsString()
  startAt?: string;

  @IsOptional()
  @IsString()
  endAt?: string;

  @IsOptional()
  @IsString()
  targetNote?: string;

  @IsOptional()
  @IsString()
  creativeText?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

class CreateSourcePageDto {
  @IsString()
  pageId!: string;

  @IsOptional()
  @IsString()
  pageName?: string;

  @IsOptional()
  @IsString()
  pageUrl?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

class RemixSourcePostDto {
  @IsString()
  pageId!: string;

  @IsOptional()
  @IsString()
  pageName?: string;
}

class UpdateCampaignDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  postId?: string;

  @IsOptional()
  @IsString()
  objective?: string;

  @IsOptional()
  @IsString()
  adAccountId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  dailyBudget?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalBudget?: number;

  @IsOptional()
  @IsString()
  startAt?: string;

  @IsOptional()
  @IsString()
  endAt?: string;

  @IsOptional()
  @IsString()
  targetNote?: string;

  @IsOptional()
  @IsString()
  creativeText?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  status?: string;
}

class CreateMetricDto {
  @IsString()
  campaignId!: string;

  @IsOptional()
  @IsString()
  metricDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  spend?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  impressions?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  reach?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  clicks?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  messages?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  comments?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  phoneLeads?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  appointed?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  arrived?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  signedContracts?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  workingCount?: number;

  @IsOptional()
  @IsString()
  note?: string;
}

@Controller('marketing')
export class MarketingController {
  constructor(
    private readonly marketing: MarketingService,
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

  @Get('pages')
  async pages(@Headers('authorization') authorization: string) {
    return this.marketing.pages(await this.currentUser(authorization));
  }

  @Get('posts')
  async posts(@Headers('authorization') authorization: string, @Query('status') status?: string) {
    return this.marketing.posts(await this.currentUser(authorization), status);
  }

  @Get('source-pages')
  async sourcePages(@Headers('authorization') authorization: string) {
    return this.marketing.sourcePages(await this.currentUser(authorization));
  }

  @Post('source-pages')
  async createSourcePage(@Headers('authorization') authorization: string, @Body() body: CreateSourcePageDto) {
    return this.marketing.createSourcePage(await this.currentUser(authorization), body);
  }

  @Post('source-pages/:id/pull')
  async pullSourcePage(@Headers('authorization') authorization: string, @Param('id') id: string) {
    return this.marketing.pullSourcePage(await this.currentUser(authorization), id);
  }

  @Post('source-pages/:id/pull-old')
  async pullOldSourcePage(@Headers('authorization') authorization: string, @Param('id') id: string) {
    return this.marketing.pullOldSourcePage(await this.currentUser(authorization), id);
  }

  @Get('source-posts')
  async sourcePosts(@Headers('authorization') authorization: string, @Query('sourcePageId') sourcePageId?: string) {
    return this.marketing.sourcePosts(await this.currentUser(authorization), sourcePageId);
  }

  @Post('source-posts/:id/remix')
  async remixSourcePost(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: RemixSourcePostDto,
  ) {
    return this.marketing.remixSourcePost(await this.currentUser(authorization), id, body);
  }

  @Post('posts')
  async createPost(@Headers('authorization') authorization: string, @Body() body: CreatePostDto) {
    return this.marketing.createPost(await this.currentUser(authorization), body);
  }

  @Patch('posts/:id')
  async updatePost(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: UpdatePostDto,
  ) {
    return this.marketing.updatePost(await this.currentUser(authorization), id, body);
  }

  @Post('posts/:id/publish')
  async publishPost(@Headers('authorization') authorization: string, @Param('id') id: string) {
    return this.marketing.publishPost(await this.currentUser(authorization), id);
  }

  @Get('campaigns')
  async campaigns(@Headers('authorization') authorization: string, @Query('status') status?: string) {
    return this.marketing.campaigns(await this.currentUser(authorization), status);
  }

  @Post('campaigns')
  async createCampaign(@Headers('authorization') authorization: string, @Body() body: CreateCampaignDto) {
    return this.marketing.createCampaign(await this.currentUser(authorization), body);
  }

  @Patch('campaigns/:id')
  async updateCampaign(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: UpdateCampaignDto,
  ) {
    return this.marketing.updateCampaign(await this.currentUser(authorization), id, body);
  }

  @Post('campaigns/:id/prepare')
  async prepareCampaign(@Headers('authorization') authorization: string, @Param('id') id: string) {
    return this.marketing.prepareCampaign(await this.currentUser(authorization), id);
  }

  @Get('metrics')
  async metrics(@Headers('authorization') authorization: string, @Query('campaignId') campaignId?: string) {
    return this.marketing.metrics(await this.currentUser(authorization), campaignId);
  }

  @Post('metrics')
  async createMetric(@Headers('authorization') authorization: string, @Body() body: CreateMetricDto) {
    return this.marketing.createMetric(await this.currentUser(authorization), body);
  }

  @Get('performance')
  async performance(@Headers('authorization') authorization: string) {
    return this.marketing.performance(await this.currentUser(authorization));
  }

  @Get('summary')
  async summary(@Headers('authorization') authorization: string) {
    return this.marketing.summary(await this.currentUser(authorization));
  }
}
