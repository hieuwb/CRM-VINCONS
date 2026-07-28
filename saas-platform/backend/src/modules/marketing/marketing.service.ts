import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { IntegrationProvider } from '@prisma/client';
import { requireCompanyId } from '../../common/company-scope';
import { RequestUser } from '../../common/request-user';
import { PrismaService } from '../../prisma/prisma.service';
import { IntegrationsService } from '../integrations/integrations.service';

const GRAPH = 'https://graph.facebook.com/v21.0';

type FacebookPageConfig = {
  pageId: string;
  token: string;
  name?: string;
};

type AiSecret = {
  apiKey: string;
  model?: string;
};

function normalizePages(input: any): FacebookPageConfig[] {
  const pages: FacebookPageConfig[] = [];
  const seen = new Set<string>();
  const add = (page: any) => {
    const pageId = String(page?.pageId || page?.id || '').trim();
    const token = String(page?.token || '').trim();
    if (!pageId || !token) return;
    const key = `${pageId}\n${token}`;
    if (seen.has(key)) return;
    seen.add(key);
    pages.push({ pageId, token, name: String(page?.name || page?.pageName || '').trim() });
  };
  if (Array.isArray(input?.pages)) input.pages.forEach(add);
  add(input);
  return pages;
}

function parseDate(value: string | null | undefined) {
  const text = String(value || '').trim();
  if (!text) return null;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw new BadRequestException(`Ngay khong hop le: ${text}`);
  return date;
}

function numberInput(value: any) {
  const number = Number(value || 0);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

function divideMoney(total: number, count: number) {
  return count > 0 ? Math.round(total / count) : null;
}

function adsAdvice(input: {
  spend: number;
  messages: number;
  phoneLeads: number;
  signedContracts: number;
  workingCount: number;
}) {
  const costPerPhone = divideMoney(input.spend, input.phoneLeads);
  const costPerSigned = divideMoney(input.spend, input.signedContracts);
  const costPerWorking = divideMoney(input.spend, input.workingCount);

  if (input.spend >= 300000 && input.phoneLeads <= 0) {
    return {
      code: 'TURN_OFF',
      label: 'Nen tat hoac doi noi dung',
      reason: 'Da tieu tien nhung chua co SDT ung vien.',
      costPerPhone,
      costPerSigned,
      costPerWorking,
    };
  }
  if (input.workingCount > 0 || (input.signedContracts > 0 && (costPerSigned || 0) <= 500000)) {
    return {
      code: 'SCALE',
      label: 'Nen tang ngan sach',
      reason: 'Da co ung vien ky hop dong/di lam voi chi phi hop ly.',
      costPerPhone,
      costPerSigned,
      costPerWorking,
    };
  }
  if (input.phoneLeads > 0 && input.signedContracts <= 0 && input.spend >= 500000) {
    return {
      code: 'REVIEW',
      label: 'Can xem lai chat luong lead',
      reason: 'Co SDT nhung chua ra hop dong, can kiem tra noi dung va tu van.',
      costPerPhone,
      costPerSigned,
      costPerWorking,
    };
  }
  if (input.messages > 0 || input.phoneLeads > 0) {
    return {
      code: 'KEEP_TESTING',
      label: 'Giu de test them',
      reason: 'Da co tin nhan/SDT, tiep tuc theo doi them truoc khi tang tien.',
      costPerPhone,
      costPerSigned,
      costPerWorking,
    };
  }
  return {
    code: 'NEW',
    label: 'Moi tao, chua du du lieu',
    reason: 'Hay cap nhat so lieu sau moi ngay chay ADS.',
    costPerPhone,
    costPerSigned,
    costPerWorking,
  };
}

function parseAiSecret(secret: string | null | undefined): AiSecret | null {
  const raw = String(secret || '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const apiKey = String(parsed.apiKey || parsed.key || parsed.token || '').trim();
    if (!apiKey) return null;
    return { apiKey, model: String(parsed.model || '').trim() || undefined };
  } catch {
    return { apiKey: raw };
  }
}

function normalizeSourcePageId(input: any) {
  const raw = String(input?.pageId || input?.pageUrl || '').trim();
  const fromUrl = raw.match(/facebook\.com\/(?:profile\.php\?id=)?([^/?#&]+)/i);
  return String(input?.pageId || (fromUrl ? fromUrl[1] : raw))
    .replace(/^@/, '')
    .trim();
}

function extractAttachment(item: any) {
  const attachment = item?.attachments?.data?.[0] || {};
  const media = attachment.media || {};
  return {
    mediaUrl: String(media?.source || media?.image?.src || attachment?.url || '').trim() || null,
    mediaType: String(attachment?.type || '').trim() || null,
  };
}

function safeRecruitmentCaption(sourceText: string) {
  const base = String(sourceText || '').replace(/\s+/g, ' ').trim();
  const topic = base ? base.slice(0, 180) : 'tuyen dung cong nhan xay dung Vincons';
  return [
    'VINCONS TUYEN DUNG CONG NHAN XAY DUNG',
    `Noi dung tham khao: ${topic}`,
    'Thu nhap NET theo tay nghe: phu tro 14tr, bac 3 khoang 16-19tr, bac 2 khoang 22-26tr, bac 1 khoang 27-33tr.',
    'Lam dung 8 tieng/ngay, neu them gio se tinh tang ca.',
    'Anh/chi de lai SDT, tay nghe va du an mong muon de nhan vien tuyen dung lien he tu van.',
    'Xem them: https://tuyendungvincons.vercel.app/',
  ].join('\n');
}

function facebookError(data: any) {
  const msg = data?.error?.message || data?.message || 'Facebook khong tra ve du lieu hop le.';
  if (/expired|invalid|OAuthException|Error validating access token|code 190/i.test(msg)) {
    return 'Token Facebook da het han/khong hop le. Vao Cai dat Facebook va cap nhat Page Access Token.';
  }
  if (/permission|requires/i.test(msg)) {
    return `Facebook thieu quyen dang bai/quang cao: ${msg}`;
  }
  return `Facebook bao loi: ${msg}`;
}

async function fetchJson(url: string, init: RequestInit) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new BadRequestException(facebookError(data));
  return data;
}

@Injectable()
export class MarketingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
  ) {}

  private async facebookPages(companyId: string) {
    const credential = await this.integrations.readCompanySecret(companyId, IntegrationProvider.FACEBOOK);
    if (!credential?.secret) return [];
    try {
      return normalizePages(JSON.parse(credential.secret));
    } catch {
      const metadata = credential.metadata as any;
      return normalizePages({ ...(metadata || {}), token: credential.secret });
    }
  }

  private async pageFor(companyId: string, pageId: string) {
    const pages = await this.facebookPages(companyId);
    return pages.find((page) => page.pageId === pageId) || null;
  }

  private async firstFacebookToken(companyId: string) {
    const pages = await this.facebookPages(companyId);
    return pages.find((page) => page.token)?.token || '';
  }

  private async saveSourceFeedItems(companyId: string, sourcePageId: string, items: any[]) {
    let saved = 0;
    for (const item of items || []) {
      const facebookPostId = String(item.id || '').trim();
      if (!facebookPostId) continue;
      const media = extractAttachment(item);
      await this.prisma.marketingSourcePost.upsert({
        where: { companyId_facebookPostId: { companyId, facebookPostId } },
        create: {
          companyId,
          sourcePageId,
          facebookPostId,
          sourceUrl: String(item.permalink_url || '').trim() || null,
          message: String(item.message || '').trim() || null,
          mediaUrl: media.mediaUrl,
          mediaType: media.mediaType,
          raw: item,
          postedAt: parseDate(item.created_time),
        },
        update: {
          sourceUrl: String(item.permalink_url || '').trim() || null,
          message: String(item.message || '').trim() || null,
          mediaUrl: media.mediaUrl,
          mediaType: media.mediaType,
          raw: item,
          postedAt: parseDate(item.created_time),
        },
      });
      saved += 1;
    }
    return saved;
  }

  async pages(user: RequestUser) {
    const companyId = requireCompanyId(user);
    const pages = await this.facebookPages(companyId);
    return pages.map((page) => ({
      pageId: page.pageId,
      name: page.name || page.pageId,
    }));
  }

  async sourcePages(user: RequestUser) {
    const companyId = requireCompanyId(user);
    return this.prisma.marketingSourcePage.findMany({
      where: { companyId },
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
      include: { _count: { select: { posts: true } } },
    });
  }

  async createSourcePage(user: RequestUser, input: any) {
    const companyId = requireCompanyId(user);
    const pageId = normalizeSourcePageId(input);
    if (!pageId) throw new BadRequestException('Chua nhap Page ID hoac link Page nguon.');
    return this.prisma.marketingSourcePage.upsert({
      where: { companyId_pageId: { companyId, pageId } },
      create: {
        companyId,
        pageId,
        pageName: String(input.pageName || input.name || '').trim() || null,
        pageUrl: String(input.pageUrl || '').trim() || null,
        note: String(input.note || '').trim() || null,
        createdById: user.id,
      },
      update: {
        pageName: String(input.pageName || input.name || '').trim() || undefined,
        pageUrl: String(input.pageUrl || '').trim() || undefined,
        note: typeof input.note === 'string' ? String(input.note).trim() || null : undefined,
        isActive: true,
      },
    });
  }

  async sourcePosts(user: RequestUser, sourcePageId?: string) {
    const companyId = requireCompanyId(user);
    return this.prisma.marketingSourcePost.findMany({
      where: {
        companyId,
        ...(sourcePageId ? { sourcePageId } : {}),
      },
      orderBy: [{ postedAt: 'desc' }, { createdAt: 'desc' }],
      take: 120,
      include: { sourcePage: true },
    });
  }

  async pullSourcePage(user: RequestUser, id: string) {
    const companyId = requireCompanyId(user);
    const source = await this.prisma.marketingSourcePage.findFirst({ where: { id, companyId } });
    if (!source) throw new NotFoundException('Khong tim thay Page nguon.');
    const token = await this.firstFacebookToken(companyId);
    if (!token) throw new BadRequestException('Chua co token Facebook. Vao CSKH bam Dong bo token truoc.');

    const params = new URLSearchParams();
    params.set('access_token', token);
    params.set('limit', '15');
    params.set(
      'fields',
      'id,message,created_time,permalink_url,attachments{media,url,type,target}',
    );
    const data = await fetchJson(`${GRAPH}/${encodeURIComponent(source.pageId)}/posts?${params.toString()}`, {
      method: 'GET',
    });

    const saved = await this.saveSourceFeedItems(companyId, source.id, data?.data || []);
    await this.prisma.marketingSourcePage.update({
      where: { id: source.id },
      data: { lastPulledAt: new Date() },
    });
    return { ok: true, saved };
  }

  async pullOldSourcePage(user: RequestUser, id: string) {
    const companyId = requireCompanyId(user);
    const source = await this.prisma.marketingSourcePage.findFirst({ where: { id, companyId } });
    if (!source) throw new NotFoundException('Khong tim thay Page nguon.');
    const token = await this.firstFacebookToken(companyId);
    if (!token) throw new BadRequestException('Chua co token Facebook. Vao CSKH bam Dong bo token truoc.');

    const oldest = await this.prisma.marketingSourcePost.findFirst({
      where: { companyId, sourcePageId: source.id, postedAt: { not: null } },
      orderBy: { postedAt: 'asc' },
      select: { postedAt: true },
    });

    const params = new URLSearchParams();
    params.set('access_token', token);
    params.set('limit', '25');
    params.set(
      'fields',
      'id,message,created_time,permalink_url,attachments{media,url,type,target}',
    );
    if (oldest?.postedAt) {
      params.set('until', String(Math.floor(oldest.postedAt.getTime() / 1000) - 1));
    }

    const data = await fetchJson(`${GRAPH}/${encodeURIComponent(source.pageId)}/posts?${params.toString()}`, {
      method: 'GET',
    });
    const saved = await this.saveSourceFeedItems(companyId, source.id, data?.data || []);
    await this.prisma.marketingSourcePage.update({
      where: { id: source.id },
      data: { lastPulledAt: new Date() },
    });
    return { ok: true, saved, mode: oldest?.postedAt ? 'older' : 'latest' };
  }

  async posts(user: RequestUser, status?: string) {
    const companyId = requireCompanyId(user);
    return this.prisma.marketingPost.findMany({
      where: {
        companyId,
        ...(status ? { status } : {}),
      },
      orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
      take: 200,
      include: { campaigns: true },
    });
  }

  async createPost(user: RequestUser, input: any) {
    const companyId = requireCompanyId(user);
    const content = String(input.content || '').trim();
    if (!content) throw new BadRequestException('Chua nhap noi dung bai dang.');
    const pageId = String(input.pageId || '').trim();
    if (!pageId) throw new BadRequestException('Chua chon Page Facebook.');
    return this.prisma.marketingPost.create({
      data: {
        companyId,
        pageId,
        pageName: String(input.pageName || '').trim() || null,
        content,
        mediaUrl: String(input.mediaUrl || '').trim() || null,
        scheduledAt: parseDate(input.scheduledAt),
        note: String(input.note || '').trim() || null,
        createdById: user.id,
      },
    });
  }

  async updatePost(user: RequestUser, id: string, input: any) {
    const companyId = requireCompanyId(user);
    const post = await this.prisma.marketingPost.findFirst({ where: { id, companyId } });
    if (!post) throw new NotFoundException('Khong tim thay bai dang.');
    if (post.status === 'PUBLISHED') {
      throw new BadRequestException('Bai da dang len Facebook, khong sua noi dung tu phan mem.');
    }
    return this.prisma.marketingPost.update({
      where: { id: post.id },
      data: {
        pageId: input.pageId ? String(input.pageId).trim() : undefined,
        pageName: typeof input.pageName === 'string' ? String(input.pageName).trim() || null : undefined,
        content: typeof input.content === 'string' ? String(input.content).trim() : undefined,
        mediaUrl: typeof input.mediaUrl === 'string' ? String(input.mediaUrl).trim() || null : undefined,
        scheduledAt: typeof input.scheduledAt === 'string' ? parseDate(input.scheduledAt) : undefined,
        status: input.status || undefined,
        note: typeof input.note === 'string' ? String(input.note).trim() || null : undefined,
      },
    });
  }

  async publishPost(user: RequestUser, id: string) {
    const companyId = requireCompanyId(user);
    const post = await this.prisma.marketingPost.findFirst({ where: { id, companyId } });
    if (!post) throw new NotFoundException('Khong tim thay bai dang.');
    if (post.status === 'PUBLISHED' && post.facebookPostId) return post;

    const page = await this.pageFor(companyId, post.pageId);
    if (!page) throw new BadRequestException('Page nay chua co token. Bam Dong bo token o CSKH truoc.');

    const params = new URLSearchParams();
    params.set('access_token', page.token);
    params.set('message', post.content);
    if (post.mediaUrl) params.set('link', post.mediaUrl);

    const data = await fetchJson(`${GRAPH}/${encodeURIComponent(post.pageId)}/feed`, {
      method: 'POST',
      body: params,
    });

    return this.prisma.marketingPost.update({
      where: { id: post.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
        facebookPostId: String(data.id || ''),
        pageName: post.pageName || page.name || null,
      },
    });
  }

  async campaigns(user: RequestUser, status?: string) {
    const companyId = requireCompanyId(user);
    return this.prisma.marketingCampaign.findMany({
      where: {
        companyId,
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { post: true, metricRows: { orderBy: { metricDate: 'desc' }, take: 5 } },
    });
  }

  async createCampaign(user: RequestUser, input: any) {
    const companyId = requireCompanyId(user);
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('Chua nhap ten chien dich ADS.');
    if (input.postId) {
      const post = await this.prisma.marketingPost.findFirst({ where: { id: String(input.postId), companyId } });
      if (!post) throw new BadRequestException('Bai dang gan ADS khong ton tai.');
    }
    return this.prisma.marketingCampaign.create({
      data: {
        companyId,
        postId: String(input.postId || '').trim() || null,
        name,
        objective: String(input.objective || 'MESSAGES').trim() || 'MESSAGES',
        specialAdCategory: 'EMPLOYMENT',
        adAccountId: String(input.adAccountId || '').trim() || null,
        dailyBudget: Number(input.dailyBudget || 0) || null,
        totalBudget: Number(input.totalBudget || 0) || null,
        startAt: parseDate(input.startAt),
        endAt: parseDate(input.endAt),
        targetNote: String(input.targetNote || '').trim() || null,
        creativeText: String(input.creativeText || '').trim() || null,
        note: String(input.note || '').trim() || null,
        createdById: user.id,
      },
    });
  }

  async updateCampaign(user: RequestUser, id: string, input: any) {
    const companyId = requireCompanyId(user);
    const campaign = await this.prisma.marketingCampaign.findFirst({ where: { id, companyId } });
    if (!campaign) throw new NotFoundException('Khong tim thay chien dich ADS.');
    return this.prisma.marketingCampaign.update({
      where: { id: campaign.id },
      data: {
        postId: typeof input.postId === 'string' ? input.postId || null : undefined,
        name: typeof input.name === 'string' ? String(input.name).trim() : undefined,
        objective: typeof input.objective === 'string' ? String(input.objective).trim() || 'MESSAGES' : undefined,
        status: typeof input.status === 'string' ? String(input.status).trim() || 'DRAFT' : undefined,
        adAccountId: typeof input.adAccountId === 'string' ? String(input.adAccountId).trim() || null : undefined,
        dailyBudget: typeof input.dailyBudget === 'number' ? input.dailyBudget || null : undefined,
        totalBudget: typeof input.totalBudget === 'number' ? input.totalBudget || null : undefined,
        startAt: typeof input.startAt === 'string' ? parseDate(input.startAt) : undefined,
        endAt: typeof input.endAt === 'string' ? parseDate(input.endAt) : undefined,
        targetNote: typeof input.targetNote === 'string' ? String(input.targetNote).trim() || null : undefined,
        creativeText: typeof input.creativeText === 'string' ? String(input.creativeText).trim() || null : undefined,
        note: typeof input.note === 'string' ? String(input.note).trim() || null : undefined,
      },
    });
  }

  async prepareCampaign(user: RequestUser, id: string) {
    const companyId = requireCompanyId(user);
    const campaign = await this.prisma.marketingCampaign.findFirst({
      where: { id, companyId },
      include: { post: true },
    });
    if (!campaign) throw new NotFoundException('Khong tim thay chien dich ADS.');
    if (!campaign.adAccountId) {
      return this.prisma.marketingCampaign.update({
        where: { id: campaign.id },
        data: {
          status: 'READY_MANUAL',
          note:
            'Chua co Ad Account ID/quyen ads_management. Hay tao quang cao trong Meta Ads Manager theo thong tin nhap, chon Special Ad Category: Employment.',
        },
      });
    }
    return this.prisma.marketingCampaign.update({
      where: { id: campaign.id },
      data: {
        status: 'READY_API',
        note:
          'Da san sang cho Marketing API. Buoc tiep theo can token Business co quyen ads_management de tao campaign/ad set/ad that.',
      },
    });
  }

  async metrics(user: RequestUser, campaignId?: string) {
    const companyId = requireCompanyId(user);
    return this.prisma.marketingAdMetric.findMany({
      where: {
        companyId,
        ...(campaignId ? { campaignId } : {}),
      },
      orderBy: [{ metricDate: 'desc' }, { createdAt: 'desc' }],
      take: 300,
      include: { campaign: { include: { post: true } } },
    });
  }

  async createMetric(user: RequestUser, input: any) {
    const companyId = requireCompanyId(user);
    const campaignId = String(input.campaignId || '').trim();
    if (!campaignId) throw new BadRequestException('Chua chon chien dich ADS.');
    const campaign = await this.prisma.marketingCampaign.findFirst({ where: { id: campaignId, companyId } });
    if (!campaign) throw new BadRequestException('Chien dich ADS khong ton tai.');

    return this.prisma.marketingAdMetric.create({
      data: {
        companyId,
        campaignId,
        metricDate: parseDate(input.metricDate) || new Date(),
        spend: numberInput(input.spend),
        impressions: numberInput(input.impressions),
        reach: numberInput(input.reach),
        clicks: numberInput(input.clicks),
        messages: numberInput(input.messages),
        comments: numberInput(input.comments),
        phoneLeads: numberInput(input.phoneLeads),
        appointed: numberInput(input.appointed),
        arrived: numberInput(input.arrived),
        signedContracts: numberInput(input.signedContracts),
        workingCount: numberInput(input.workingCount),
        note: String(input.note || '').trim() || null,
        createdById: user.id,
      },
    });
  }

  async performance(user: RequestUser) {
    const companyId = requireCompanyId(user);
    const campaigns = await this.prisma.marketingCampaign.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      include: {
        post: true,
        metricRows: { orderBy: { metricDate: 'desc' }, take: 60 },
      },
      take: 200,
    });

    return campaigns.map((campaign) => {
      const total = campaign.metricRows.reduce(
        (sum, item) => ({
          spend: sum.spend + item.spend,
          impressions: sum.impressions + item.impressions,
          reach: sum.reach + item.reach,
          clicks: sum.clicks + item.clicks,
          messages: sum.messages + item.messages,
          comments: sum.comments + item.comments,
          phoneLeads: sum.phoneLeads + item.phoneLeads,
          appointed: sum.appointed + item.appointed,
          arrived: sum.arrived + item.arrived,
          signedContracts: sum.signedContracts + item.signedContracts,
          workingCount: sum.workingCount + item.workingCount,
        }),
        {
          spend: 0,
          impressions: 0,
          reach: 0,
          clicks: 0,
          messages: 0,
          comments: 0,
          phoneLeads: 0,
          appointed: 0,
          arrived: 0,
          signedContracts: 0,
          workingCount: 0,
        },
      );
      return {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        objective: campaign.objective,
        dailyBudget: campaign.dailyBudget,
        post: campaign.post,
        totals: total,
        advice: adsAdvice(total),
        lastMetricAt: campaign.metricRows[0]?.metricDate || null,
      };
    });
  }

  private async rewriteWithOpenAi(companyId: string, sourceText: string) {
    const credential = await this.integrations.readCompanySecret(companyId, IntegrationProvider.OPENAI);
    const secret = parseAiSecret(credential?.secret);
    if (!secret) return '';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: secret.model || 'gpt-4o-mini',
        temperature: 0.55,
        max_tokens: 320,
        messages: [
          {
            role: 'system',
            content:
              'Ban la nhan vien marketing tuyen dung Vincons. Hay viet lai thanh bai tuyen dung moi, khong copy nguyen van, khong lay thong tin rieng, khong cam ket sai. Muc tieu la ung vien de lai SDT. Viet ngan gon, ro muc luong/chinh sach neu phu hop, them link https://tuyendungvincons.vercel.app/.',
          },
          { role: 'user', content: `Bai nguon tham khao:\n${sourceText}` },
        ],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) return '';
    return String(data?.choices?.[0]?.message?.content || '').trim();
  }

  private async rewriteWithGemini(companyId: string, sourceText: string) {
    const credential = await this.integrations.readCompanySecret(companyId, IntegrationProvider.GEMINI);
    const secret = parseAiSecret(credential?.secret);
    if (!secret) return '';
    const model = encodeURIComponent(secret.model || 'gemini-2.5-flash');
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(secret.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text:
                  'Ban la nhan vien marketing tuyen dung Vincons. Hay viet lai thanh bai tuyen dung moi, khong copy nguyen van, khong lay thong tin rieng, khong cam ket sai. Muc tieu la ung vien de lai SDT. Viet ngan gon, them link https://tuyendungvincons.vercel.app/.',
              },
            ],
          },
          generationConfig: { temperature: 0.55, maxOutputTokens: 320 },
          contents: [{ role: 'user', parts: [{ text: `Bai nguon tham khao:\n${sourceText}` }] }],
        }),
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) return '';
    return String(data?.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('') || '').trim();
  }

  async remixSourcePost(user: RequestUser, id: string, input: any = {}) {
    const companyId = requireCompanyId(user);
    const source = await this.prisma.marketingSourcePost.findFirst({
      where: { id, companyId },
      include: { sourcePage: true },
    });
    if (!source) throw new NotFoundException('Khong tim thay bai tham khao.');
    const targetPageId = String(input.pageId || '').trim();
    if (!targetPageId) throw new BadRequestException('Chua chon Page de tao bai nhap.');

    const sourceText = String(source.message || '').trim();
    let content = '';
    try {
      content = await this.rewriteWithOpenAi(companyId, sourceText);
    } catch {
      content = '';
    }
    if (!content) {
      try {
        content = await this.rewriteWithGemini(companyId, sourceText);
      } catch {
        content = '';
      }
    }
    if (!content) content = safeRecruitmentCaption(sourceText);

    const post = await this.prisma.marketingPost.create({
      data: {
        companyId,
        pageId: targetPageId,
        pageName: String(input.pageName || '').trim() || null,
        content,
        mediaUrl: null,
        note: `Tao lai tu bai tham khao ${source.sourceUrl || source.facebookPostId}. Hay dung anh/video noi bo hoac duoc phep truoc khi dang.`,
        createdById: user.id,
      },
    });
    await this.prisma.marketingSourcePost.update({
      where: { id: source.id },
      data: { status: 'REMIXED', remixedPostId: post.id },
    });
    return post;
  }

  async summary(user: RequestUser) {
    const companyId = requireCompanyId(user);
    const [posts, publishedPosts, campaigns, readyCampaigns, sourcePages, sourcePosts, metricRows] = await Promise.all([
      this.prisma.marketingPost.count({ where: { companyId } }),
      this.prisma.marketingPost.count({ where: { companyId, status: 'PUBLISHED' } }),
      this.prisma.marketingCampaign.count({ where: { companyId } }),
      this.prisma.marketingCampaign.count({ where: { companyId, status: { in: ['READY_MANUAL', 'READY_API'] } } }),
      this.prisma.marketingSourcePage.count({ where: { companyId, isActive: true } }),
      this.prisma.marketingSourcePost.count({ where: { companyId } }),
      this.prisma.marketingAdMetric.aggregate({
        where: { companyId },
        _sum: { spend: true, phoneLeads: true, signedContracts: true, workingCount: true },
      }),
    ]);
    return {
      posts,
      publishedPosts,
      campaigns,
      readyCampaigns,
      sourcePages,
      sourcePosts,
      spend: metricRows._sum.spend || 0,
      phoneLeads: metricRows._sum.phoneLeads || 0,
      signedContracts: metricRows._sum.signedContracts || 0,
      workingCount: metricRows._sum.workingCount || 0,
    };
  }
}
