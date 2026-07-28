import { BadRequestException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationProvider } from '@prisma/client';
import { requireCompanyId } from '../../common/company-scope';
import { RequestUser } from '../../common/request-user';
import { PrismaService } from '../../prisma/prisma.service';
import { IntegrationsService } from '../integrations/integrations.service';

const GRAPH = 'https://graph.facebook.com/v21.0';
const RECRUITMENT_WEBSITE = 'https://tuyendungvincons.vercel.app/';
const FIXED_CSKH_BOT_REPLY = 'A/c cứ để lại sdt mai e gọi phỏng vấn ạ';
const VINCONS_TRADES = [
  'Xay',
  'Trat trong',
  'Op lat',
  'Thach cao',
  'Trat ngoai',
  'Son ba',
  'Cop pha',
  'Be tong',
  'Giao ngoai',
  'Lanh to',
  'Cot thep',
  'Can nen',
  'Chong tham',
  'Co khi',
  'Tho han',
  'Phu tro',
];

type FacebookPageConfig = {
  pageId: string;
  token: string;
  name?: string;
};

type FacebookConfig = {
  pages: FacebookPageConfig[];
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

function facebookError(data: any) {
  const msg = data?.error?.message || data?.message || 'Facebook khong tra ve du lieu hop le.';
  if (/expired|invalid|OAuthException|Error validating access token|code 190/i.test(msg)) {
    return 'Token Facebook da het han/khong hop le. Vao Cai dat Facebook va cap nhat Page Access Token.';
  }
  return `Facebook bao loi: ${msg}`;
}

function looksDifficult(text: string) {
  const value = text.toLocaleLowerCase('vi-VN');
  const keywords = [
    'khiếu nại',
    'khieu nai',
    'lừa',
    'lua dao',
    'không đúng',
    'khong dung',
    'bị trừ',
    'bi tru',
    'chửi',
    'bức xúc',
    'buc xuc',
    'tai nạn',
    'tai nan',
    'bồi thường',
    'boi thuong',
    'không nhận lương',
    'khong nhan luong',
  ];
  return keywords.some((item) => value.includes(item));
}

function normalizeText(text: string) {
  return String(text || '')
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasVietnamPhone(text: string) {
  const compact = String(text || '').replace(/[^\d+]/g, '');
  return /(?:\+?84|0)(?:3|5|7|8|9)\d{8}/.test(compact);
}

function receivedPhoneReply() {
  return 'Dạ em đã nhận được SĐT của anh/chị. Anh/chị đợi nhân viên tư vấn bên em sẽ tự động liên lạc lại để tư vấn và phỏng vấn tay nghề ạ.';
}

function isFirstBotReply(history: { direction: string; text: string | null }[]) {
  return !history.some((message) => message.direction === 'OUTBOUND');
}

function addWebsiteForFirstReply(reply: string, firstReply: boolean) {
  const text = String(reply || '').trim();
  if (!text || !firstReply || text.includes(RECRUITMENT_WEBSITE)) return text;
  return `${text}\nAnh/chị xem thêm thông tin chi tiết tại: ${RECRUITMENT_WEBSITE}`;
}

function sanitizeLearningExample(text: string) {
  return String(text || '')
    .replace(/(?:\+?84|0)(?:[\s.-]*\d){8,10}/g, '[SĐT]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

function fallbackBotReply(text: string) {
  const value = normalizeText(text);
  if (!value) return '';
  if (looksDifficult(text)) return '';
  if (hasVietnamPhone(text)) return receivedPhoneReply();

  const greeting = 'Chào anh/chị, CSKH Tuyển dụng Vincons xin phản hồi:';
  if (/(tho han|han|thợ hàn)/.test(value)) {
    return `${greeting}\nHiện vị trí thợ hàn đã đủ, anh/chị có thể làm thêm tay nghề khác như cốp pha, cơ khí, xây, trát, ốp lát hoặc phụ trợ không ạ? Anh/chị gửi giúp SĐT để nhân viên tuyển dụng gọi tư vấn nhanh hơn.`;
  }
  if (/(tay nghe|nghe gi|vi tri|lam duoc gi|nganh nghe|tay nghề)/.test(value)) {
    return `${greeting}\nCác tay nghề đang tuyển gồm: ${VINCONS_TRADES.join(', ')}. Riêng thợ hàn hiện đã đủ, anh/chị cho em xin SĐT và tay nghề khác có thể làm để bên em tư vấn dự án phù hợp ạ.`;
  }
  if (/(luong|thu nhap|bac|net|phu tro|tho moi|tho chinh|tho ca|to truong)/.test(value)) {
    return `${greeting}\n- Phụ trợ: 14 triệu NET/tháng.\n- Thợ mới biết nghề/Bậc 3: khoảng 16 - 19 triệu NET/tháng.\n- Thợ chính/Bậc 2: khoảng 22 - 26 triệu NET/tháng.\n- Thợ cả/Bậc 1: khoảng 27 - 33 triệu NET/tháng.\n- Tổ trưởng: khoảng 32 - trên 41 triệu NET/tháng theo bậc.\nLàm đúng 8 tiếng/ngày, nếu thêm giờ sẽ tính tăng ca. Tuyệt đối không có việc làm 12 tiếng không có tăng ca.\nAnh/chị gửi giúp họ tên, năm sinh, SĐT, tay nghề và dự án muốn ứng tuyển để cán bộ tuyển dụng hỗ trợ.`;
  }
  if (/(ho so|giay to|can chuan bi|cccd|can cuoc|kham suc khoe)/.test(value)) {
    return `${greeting}\nHồ sơ nhận việc cần chuẩn bị gồm CCCD photo không cần công chứng và giấy khám sức khỏe. Khi có lịch nhận việc, cán bộ tuyển dụng sẽ gửi thêm địa điểm tiếp đón cụ thể.`;
  }
  if (/(bao hiem|bhxh|bhyt|bhtn|tnld|bao ho|dong phuc)/.test(value)) {
    return `${greeting}\nVincons có trang bị đồng phục, bảo hộ lao động theo tiêu chuẩn công ty; có bảo hiểm TNLĐ 24/7 từ khi có mặt tại công trường; BHXH, BHYT, BHTN thực hiện theo quy định pháp luật.`;
  }
  if (/(an|o|ktx|lan trai|di lai|cho o|nha o)/.test(value)) {
    return `${greeting}\nCông nhân được hỗ trợ bữa ăn tương đương 100.000 đồng/ngày, bố trí lán trại/KTX hoặc chỗ ở tương đương theo khu vực, có hỗ trợ di chuyển lần đầu tới dự án theo chính sách công ty.`;
  }
  if (/(gio lam|8 tieng|12 tieng|tang ca|lam them)/.test(value)) {
    return `${greeting}\nLàm đúng 8 tiếng/ngày. Nếu phát sinh làm thêm giờ sẽ tính tăng ca. Tuyệt đối không có việc làm 12 tiếng không có tăng ca.`;
  }
  if (/(ung tuyen|xin viec|can viec|di lam|nhan viec|du an|con tuyen|tuyen khong)/.test(value)) {
    return `${greeting}\nAnh/chị gửi giúp các thông tin: họ tên, năm sinh, quê quán, số điện thoại, tay nghề, bậc tay nghề, dự án muốn ứng tuyển và ngày dự kiến đến dự án ký hợp đồng. Cán bộ tuyển dụng sẽ kiểm tra và liên hệ lại.`;
  }
  if (/(chao|alo|hello|hi|tu van|hoi|ib|inbox)/.test(value)) {
    return `${greeting}\nAnh/chị cần tư vấn về dự án, mức lương, hồ sơ nhận việc hay lịch đến ký hợp đồng ạ? Anh/chị gửi giúp họ tên, SĐT và tay nghề để bên em hỗ trợ nhanh hơn.`;
  }
  return '';
}

function parseAiSecret(secret: string | null | undefined): AiSecret | null {
  const raw = String(secret || '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const apiKey = String(parsed.apiKey || parsed.key || parsed.token || '').trim();
    if (!apiKey) return null;
    return {
      apiKey,
      model: String(parsed.model || '').trim() || undefined,
    };
  } catch {
    return { apiKey: raw };
  }
}

function vinconsBotSystemPrompt() {
  return [
    'Bạn là CSKH tuyển dụng Vincons, nói tiếng Việt tự nhiên, thân thiện, ngắn gọn như người thật.',
    'Chỉ trả lời các nội dung liên quan tuyển dụng công nhân Vincons: dự án, lương NET, bậc tay nghề, hồ sơ, CCCD, lịch đến dự án ký hợp đồng, ăn ở, đi lại, bảo hiểm, bảo hộ, giờ làm, tăng ca, chính sách công nhân.',
    'Mục tiêu chính là xin thông tin ứng viên: họ tên, năm sinh, quê quán, số điện thoại, tay nghề, bậc tay nghề, dự án muốn ứng tuyển, ngày dự kiến đến dự án ký hợp đồng.',
    'Nếu ứng viên hỏi chủ đề lệch như chuyện cá nhân, đùa, hỏi linh tinh, chính trị, vay tiền, mua bán, học tập, tình cảm, hãy trả lời lịch sự rằng mình chỉ hỗ trợ tuyển dụng Vincons rồi kéo lại việc gửi SĐT và thông tin ứng tuyển.',
    'Không bịa thông tin ngoài chính sách đã biết. Nếu thiếu thông tin, mời ứng viên để lại SĐT để cán bộ tuyển dụng gọi tư vấn.',
    'Thông tin lương tham khảo: phụ trợ 14 triệu NET/tháng; thợ mới biết nghề/Bậc 3 khoảng 16-19 triệu NET; thợ chính/Bậc 2 khoảng 22-26 triệu NET; thợ cả/Bậc 1 khoảng 27-33 triệu NET; tổ trưởng khoảng 32 đến trên 41 triệu NET theo bậc và năng lực.',
    'Phải nhấn mạnh khi hỏi về giờ làm hoặc lương: Làm đúng 8 tiếng/ngày, nếu thêm giờ sẽ tính tăng ca. Tuyệt đối không có việc làm 12 tiếng không có tăng ca.',
    'Hồ sơ nhận việc thường gồm CCCD photo không cần công chứng và giấy khám sức khỏe.',
    'Chính sách: có đồng phục, bảo hộ lao động, bảo hiểm TNLĐ 24/7 từ khi có mặt tại công trường; BHXH/BHYT/BHTN theo quy định; hỗ trợ bữa ăn tương đương 100.000 đồng/ngày; hỗ trợ chỗ ở lán trại/KTX hoặc tương đương theo khu vực; hỗ trợ di chuyển lần đầu tới dự án theo chính sách.',
    'Không dùng markdown phức tạp. Trả lời tối đa 6 câu hoặc 6 dòng. Luôn kết bằng một câu gợi ý ứng viên gửi SĐT/thông tin nếu phù hợp.',
  ].join('\n');
}

function userPromptForBot(currentText: string, history: { direction: string; text: string | null }[]) {
  const recent = history
    .filter((message) => message.text)
    .slice(-8)
    .map((message) => `${message.direction === 'INBOUND' ? 'Ứng viên' : 'CSKH'}: ${message.text}`)
    .join('\n');
  return [
    recent ? `Ngữ cảnh gần đây:\n${recent}` : '',
    `Tin mới của ứng viên: ${currentText}`,
    'Hãy trả lời tin mới này theo đúng vai trò CSKH tuyển dụng Vincons.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  } finally {
    clearTimeout(timer);
  }
}

function vinconsShortBotSystemPrompt() {
  return [
    'Bạn là bot CSKH tuyển dụng Vincons. Trả lời tiếng Việt tự nhiên, rất ngắn gọn, tối đa 3 câu.',
    'Chỉ trả lời về tuyển dụng Vincons: bậc tay nghề, tay nghề, lương NET, quy trình nhận việc, hồ sơ, giờ làm, tăng ca, dự án và chính sách tóm tắt.',
    `Danh sach tay nghe dang tuyen: ${VINCONS_TRADES.join(', ')}.`,
    'Rieng Tho han hien da du, neu ung vien hoi tho han thi hoi xem anh/chi co the lam Cop pha, Co khi, Xay, Trat, Op lat, Phu tro hoac tay nghe khac khong.',
    `Cau tra loi dau tien trong moi hoi thoai phai gui website de ung vien xem chi tiet: ${RECRUITMENT_WEBSITE}`,
    'Mục tiêu cuối cùng là xin SĐT ứng viên để nhân viên tư vấn gọi lại và phỏng vấn tay nghề.',
    'Nếu ứng viên hỏi chi tiết dài hoặc muốn xem thêm, mời xem website: https://tuyendungvincons.vercel.app/',
    'Nếu ứng viên đã để lại SĐT, chỉ trả lời đúng ý: đã nhận SĐT, anh/chị đợi nhân viên tư vấn bên em liên lạc lại để tư vấn và phỏng vấn tay nghề.',
    'Nếu chủ đề lệch khỏi tuyển dụng Vincons, trả lời lịch sự rằng bên em chỉ hỗ trợ tuyển dụng Vincons rồi kéo về việc để lại SĐT, tay nghề và dự án muốn ứng tuyển.',
    'Không hỏi quá nhiều thông tin cùng lúc. Ưu tiên xin SĐT trước, sau đó mới tay nghề/bậc/dự án nếu cần.',
    'Lương tham khảo: phụ trợ 14tr NET; bậc 3 khoảng 16-19tr; bậc 2 khoảng 22-26tr; bậc 1 khoảng 27-33tr; tổ trưởng khoảng 32-41tr+.',
    'Giờ làm: Làm đúng 8 tiếng/ngày, nếu thêm giờ sẽ tính tăng ca. Tuyệt đối không có việc làm 12 tiếng không có tăng ca.',
    'Chính sách tóm tắt: có bảo hộ, đồng phục, bảo hiểm TNLĐ 24/7, BHXH/BHYT/BHTN theo quy định, hỗ trợ ăn ở/di chuyển theo dự án.',
  ].join('\n');
}

function userPromptForShortBot(
  currentText: string,
  history: { direction: string; text: string | null }[],
  styleExamples: string[],
  firstReply: boolean,
) {
  const recent = history
    .filter((message) => message.text)
    .slice(-6)
    .map((message) => `${message.direction === 'INBOUND' ? 'Ứng viên' : 'CSKH'}: ${message.text}`)
    .join('\n');
  const learned = styleExamples.length
    ? `Một vài câu trả lời cũ của nhân viên để học giọng văn, không copy thông tin riêng:\n${styleExamples
        .map((item) => `- ${item}`)
        .join('\n')}`
    : '';
  return [
    learned,
    recent ? `Ngữ cảnh gần đây:\n${recent}` : '',
    firstReply ? `Day la cau tra loi dau tien cua bot trong hoi thoai nay, phai gui kem website: ${RECRUITMENT_WEBSITE}` : '',
    `Tin mới của ứng viên: ${currentText}`,
    'Hãy trả lời ngắn, đúng trọng tâm và hướng ứng viên để lại SĐT.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

@Injectable()
export class CskhService implements OnModuleInit {
  private pollTimer?: NodeJS.Timeout;
  private isPolling = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const intervalMs = Number(this.config.get<string>('CSKH_FACEBOOK_POLL_MS') || 20000);
    if (!intervalMs || intervalMs < 15000) return;
    this.pollTimer = setInterval(() => {
      this.pollFacebookForAllCompanies().catch((error) => {
        console.error('CSKH Facebook poll failed:', error?.message || error);
      });
    }, intervalMs);
  }

  private async currentFacebookConfig(companyId: string): Promise<FacebookConfig> {
    const credential = await this.integrations.readCompanySecret(companyId, IntegrationProvider.FACEBOOK);
    if (!credential?.secret) return { pages: [] };
    try {
      const parsed = JSON.parse(credential.secret);
      return { pages: normalizePages(parsed) };
    } catch {
      const metadata = credential.metadata as any;
      return { pages: normalizePages({ ...(metadata || {}), token: credential.secret }) };
    }
  }

  private async pageFor(companyId: string, pageId: string) {
    const cfg = await this.currentFacebookConfig(companyId);
    return cfg.pages.find((page) => page.pageId === pageId) || null;
  }

  async saveFacebookConfig(user: RequestUser, input: any) {
    const companyId = requireCompanyId(user);
    const pages = normalizePages(input);
    if (!pages.length) {
      throw new BadRequestException('Chua co Page ID va Page Access Token Facebook.');
    }
    await this.integrations.saveCompanySecret(companyId, IntegrationProvider.FACEBOOK, JSON.stringify({ pages }), {
      pages: pages.map((page) => ({ pageId: page.pageId, name: page.name || '' })),
    });
    return { ok: true, pages: pages.map((page) => ({ pageId: page.pageId, name: page.name || '' })) };
  }

  async saveAiConfig(user: RequestUser, input: any) {
    const companyId = requireCompanyId(user);
    const provider = String(input?.provider || '').toUpperCase();
    if (provider !== 'OPENAI' && provider !== 'GEMINI') {
      throw new BadRequestException('Chi ho tro dong bo OpenAI hoac Gemini cho bot CSKH.');
    }
    const apiKey = String(input?.apiKey || input?.key || '').trim();
    if (!apiKey) throw new BadRequestException(`Chua nhap API key ${provider}.`);
    const model = String(input?.model || '').trim();
    await this.integrations.saveCompanySecret(
      companyId,
      provider === 'OPENAI' ? IntegrationProvider.OPENAI : IntegrationProvider.GEMINI,
      JSON.stringify({ apiKey, model }),
      { model, source: 'cskh-bot' },
    );
    return { ok: true, provider, model: model || null };
  }

  async aiStatus(user: RequestUser) {
    const companyId = requireCompanyId(user);
    const openAi = await this.integrations.readCompanySecret(companyId, IntegrationProvider.OPENAI);
    const gemini = await this.integrations.readCompanySecret(companyId, IntegrationProvider.GEMINI);
    return {
      openai: {
        configured: Boolean(parseAiSecret(openAi?.secret)),
        metadata: openAi?.metadata || null,
        lastCheckedAt: openAi?.lastCheckedAt || null,
      },
      gemini: {
        configured: Boolean(parseAiSecret(gemini?.secret)),
        metadata: gemini?.metadata || null,
        lastCheckedAt: gemini?.lastCheckedAt || null,
      },
    };
  }

  private async recentConversationMessages(companyId: string, conversationId: string) {
    return this.prisma.facebookMessage.findMany({
      where: { companyId, conversationId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { direction: true, text: true },
    });
  }

  private async learnedReplyExamples(companyId: string) {
    const items = await this.prisma.facebookMessage.findMany({
      where: {
        companyId,
        direction: 'OUTBOUND',
        sentByUserId: { not: null },
        text: { not: null },
      },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: { text: true },
    });
    return items
      .map((item) => sanitizeLearningExample(item.text || ''))
      .filter((text) => text.length >= 12)
      .slice(0, 5);
  }

  private async openAiBotReply(
    companyId: string,
    currentText: string,
    history: { direction: string; text: string | null }[],
    styleExamples: string[],
    firstReply: boolean,
  ) {
    const credential = await this.integrations.readCompanySecret(companyId, IntegrationProvider.OPENAI);
    const secret = parseAiSecret(credential?.secret);
    if (!secret) return '';

    const { res, data } = await fetchJsonWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: secret.model || 'gpt-4o-mini',
        temperature: 0.45,
        max_tokens: 220,
        messages: [
          { role: 'system', content: vinconsShortBotSystemPrompt() },
          { role: 'user', content: userPromptForShortBot(currentText, history.reverse(), styleExamples, firstReply) },
        ],
      }),
    });
    if (!res.ok || data.error) throw new Error(data?.error?.message || 'OpenAI khong phan hoi hop le.');
    return String(data?.choices?.[0]?.message?.content || '').trim();
  }

  private async geminiBotReply(
    companyId: string,
    currentText: string,
    history: { direction: string; text: string | null }[],
    styleExamples: string[],
    firstReply: boolean,
  ) {
    const credential = await this.integrations.readCompanySecret(companyId, IntegrationProvider.GEMINI);
    const secret = parseAiSecret(credential?.secret);
    if (!secret) return '';

    const model = encodeURIComponent(secret.model || 'gemini-2.5-flash');
    const { res, data } = await fetchJsonWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(secret.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: vinconsShortBotSystemPrompt() }],
          },
          generationConfig: {
            temperature: 0.45,
            maxOutputTokens: 220,
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPromptForShortBot(currentText, history.reverse(), styleExamples, firstReply) }],
            },
          ],
        }),
      },
    );
    if (!res.ok || data.error) throw new Error(data?.error?.message || 'Gemini khong phan hoi hop le.');
    return String(data?.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('') || '').trim();
  }

  private async buildAiBotReply(companyId: string, conversationId: string, text: string) {
    if (!String(text || '').trim() || looksDifficult(text)) return '';
    return FIXED_CSKH_BOT_REPLY;
  }

  async listConversations(user: RequestUser, status?: string) {
    const companyId = requireCompanyId(user);
    const where: any = { companyId };
    if (status === 'needsHuman') where.needsHuman = true;
    else if (status) where.status = status;
    const items = await this.prisma.facebookConversation.findMany({
      where,
      orderBy: [{ needsHuman: 'desc' }, { lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
      take: 200,
      include: { assignedUser: { select: { id: true, fullName: true, email: true } } },
    });
    return items;
  }

  async messages(user: RequestUser, conversationId: string) {
    const companyId = requireCompanyId(user);
    const conversation = await this.prisma.facebookConversation.findFirst({
      where: { id: conversationId, companyId },
    });
    if (!conversation) throw new NotFoundException('Khong tim thay hoi thoai.');
    const messages = await this.prisma.facebookMessage.findMany({
      where: { companyId, conversationId },
      orderBy: { createdAt: 'asc' },
      take: 300,
    });
    return { conversation, messages };
  }

  async updateConversation(user: RequestUser, conversationId: string, input: any) {
    const companyId = requireCompanyId(user);
    const conversation = await this.prisma.facebookConversation.findFirst({
      where: { id: conversationId, companyId },
    });
    if (!conversation) throw new NotFoundException('Khong tim thay hoi thoai.');
    return this.prisma.facebookConversation.update({
      where: { id: conversation.id },
      data: {
        status: input.status || undefined,
        needsHuman: typeof input.needsHuman === 'boolean' ? input.needsHuman : undefined,
        difficultReason: typeof input.difficultReason === 'string' ? input.difficultReason : undefined,
        assignedUserId: input.assignToMe ? user.id : undefined,
      },
    });
  }

  private async upsertInboundMessage(companyId: string, page: FacebookPageConfig, item: any) {
    const psid = String(item.psid || item.senderId || '').trim();
    if (!psid) return null;
    const text = String(item.text || '').trim();
    const at = item.createdAt ? new Date(item.createdAt) : new Date();
    const needsHuman = looksDifficult(text);

    const conversation = await this.prisma.facebookConversation.upsert({
      where: { companyId_pageId_psid: { companyId, pageId: page.pageId, psid } },
      create: {
        companyId,
        pageId: page.pageId,
        pageName: page.name || '',
        psid,
        senderName: item.senderName || '',
        status: needsHuman ? 'NEEDS_HUMAN' : 'NEW',
        needsHuman,
        difficultReason: needsHuman ? 'Tin nhan co tu khoa nhay cam, can nhan vien xem.' : undefined,
        lastMessage: text,
        lastMessageAt: at,
        lastInboundAt: at,
      },
      update: {
        pageName: page.name || undefined,
        senderName: item.senderName || undefined,
        status: needsHuman ? 'NEEDS_HUMAN' : undefined,
        needsHuman: needsHuman ? true : undefined,
        difficultReason: needsHuman ? 'Tin nhan co tu khoa nhay cam, can nhan vien xem.' : undefined,
        lastMessage: text || undefined,
        lastMessageAt: at,
        lastInboundAt: at,
      },
    });

    if (item.mid) {
      const existing = await this.prisma.facebookMessage.findUnique({
        where: { companyId_facebookMid: { companyId, facebookMid: item.mid } },
      });
      if (existing) return { conversation, created: false, text, at, needsHuman };
    }

    await this.prisma.facebookMessage.create({
      data: {
        companyId,
        conversationId: conversation.id,
        facebookMid: item.mid || null,
        direction: 'INBOUND',
        senderId: psid,
        senderName: item.senderName || '',
        text,
        attachments: item.attachments || undefined,
        createdAt: at,
      },
    });
    return { conversation, created: true, text, at, needsHuman };
  }

  private async upsertOutboundMessage(companyId: string, page: FacebookPageConfig, item: any) {
    const psid = String(item.psid || '').trim();
    if (!psid) return null;
    const text = String(item.text || '').trim();
    const at = item.createdAt ? new Date(item.createdAt) : new Date();

    const conversation = await this.prisma.facebookConversation.upsert({
      where: { companyId_pageId_psid: { companyId, pageId: page.pageId, psid } },
      create: {
        companyId,
        pageId: page.pageId,
        pageName: page.name || '',
        psid,
        senderName: item.recipientName || '',
        status: 'REPLIED',
        needsHuman: false,
        lastMessage: text,
        lastMessageAt: at,
      },
      update: {
        pageName: page.name || undefined,
        senderName: item.recipientName || undefined,
        lastMessage: text || undefined,
        lastMessageAt: at,
      },
    });

    if (item.mid) {
      const existing = await this.prisma.facebookMessage.findUnique({
        where: { companyId_facebookMid: { companyId, facebookMid: item.mid } },
      });
      if (existing) return conversation;
    }

    await this.prisma.facebookMessage.create({
      data: {
        companyId,
        conversationId: conversation.id,
        facebookMid: item.mid || null,
        direction: 'OUTBOUND',
        senderId: page.pageId,
        senderName: item.senderName || page.name || 'Page',
        text,
        attachments: item.attachments || undefined,
        createdAt: at,
      },
    });
    return conversation;
  }

  private async sendBotReplyIfNeeded(
    companyId: string,
    page: FacebookPageConfig,
    inbound: { conversation: any; created: boolean; text: string; at: Date; needsHuman: boolean } | null,
    options: { allowOld?: boolean } = {},
  ) {
    if (!inbound?.conversation || !inbound.created || inbound.needsHuman) return false;
    const replyText = await this.buildAiBotReply(companyId, inbound.conversation.id, inbound.text);
    if (!replyText) return false;
    const ageMs = Date.now() - inbound.at.getTime();
    if (!options.allowOld && ageMs > 10 * 60 * 1000) return false;

    const newerOutbound = await this.prisma.facebookMessage.findFirst({
      where: {
        companyId,
        conversationId: inbound.conversation.id,
        direction: 'OUTBOUND',
        createdAt: { gte: inbound.at },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (newerOutbound) return false;

    const res = await fetch(`${GRAPH}/me/messages?access_token=${encodeURIComponent(page.token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: inbound.conversation.psid },
        messaging_type: 'RESPONSE',
        message: { text: replyText },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new BadRequestException(facebookError(data));

    await this.prisma.facebookMessage.create({
      data: {
        companyId,
        conversationId: inbound.conversation.id,
        facebookMid: data.message_id || null,
        direction: 'OUTBOUND',
        senderId: page.pageId,
        senderName: 'Bot CSKH',
        text: replyText,
      },
    });
    await this.prisma.facebookConversation.update({
      where: { id: inbound.conversation.id },
      data: {
        status: 'REPLIED',
        needsHuman: false,
        lastMessage: replyText,
        lastMessageAt: new Date(),
      },
    });
    return true;
  }

  private async pullFacebookForCompany(companyId: string) {
    const cfg = await this.currentFacebookConfig(companyId);
    if (!cfg.pages.length) throw new BadRequestException('Chua cau hinh Facebook Page Access Token.');
    let saved = 0;
    const errors: string[] = [];
    for (const page of cfg.pages) {
      try {
        let url = `${GRAPH}/${encodeURIComponent(page.pageId)}/conversations?platform=messenger&fields=participants,messages.limit(25){id,message,from,created_time,attachments}&limit=50&access_token=${encodeURIComponent(page.token)}`;
        let guard = 0;
        while (url && guard++ < 20) {
          const res = await fetch(url);
          const data = await res.json();
          if (data.error) throw new Error(facebookError(data));
          for (const conv of data.data || []) {
            const person = (conv.participants?.data || []).find((p: any) => p.id !== page.pageId);
            for (const msg of conv.messages?.data || []) {
              const isOutbound = msg.from?.id === page.pageId;
              if (isOutbound) {
                await this.upsertOutboundMessage(companyId, page, {
                  psid: person?.id,
                  recipientName: person?.name || '',
                  senderName: msg.from?.name || page.name || '',
                  mid: msg.id,
                  text: msg.message || '',
                  attachments: msg.attachments || null,
                  createdAt: msg.created_time,
                });
              } else {
                const inbound = await this.upsertInboundMessage(companyId, page, {
                  psid: person?.id || msg.from?.id,
                  senderName: person?.name || msg.from?.name || '',
                  mid: msg.id,
                  text: msg.message || '',
                  attachments: msg.attachments || null,
                  createdAt: msg.created_time,
                });
                await this.sendBotReplyIfNeeded(companyId, page, inbound);
              }
              saved += 1;
            }
          }
          url = data.paging?.next || null;
        }
      } catch (error: any) {
        errors.push(`${page.name || page.pageId}: ${error.message || String(error)}`);
      }
    }
    return { ok: errors.length === 0, saved, errors };
  }

  private async pollFacebookForAllCompanies() {
    if (this.isPolling) return;
    this.isPolling = true;
    try {
      const credentials = await this.prisma.integrationCredential.findMany({
        where: { provider: IntegrationProvider.FACEBOOK, isActive: true },
        distinct: ['companyId'],
        select: { companyId: true },
      });
      for (const credential of credentials) {
        try {
          await this.pullFacebookForCompany(credential.companyId);
        } catch (error: any) {
          console.error(`CSKH Facebook poll company ${credential.companyId} failed:`, error?.message || error);
        }
      }
    } finally {
      this.isPolling = false;
    }
  }

  async pullFacebook(user: RequestUser) {
    return this.pullFacebookForCompany(requireCompanyId(user));
  }

  async reply(user: RequestUser, conversationId: string, text: string) {
    const companyId = requireCompanyId(user);
    const body = String(text || '').trim();
    if (!body) throw new BadRequestException('Vui long nhap noi dung tra loi.');
    const conversation = await this.prisma.facebookConversation.findFirst({
      where: { id: conversationId, companyId },
    });
    if (!conversation) throw new NotFoundException('Khong tim thay hoi thoai.');
    const page = await this.pageFor(companyId, conversation.pageId);
    if (!page) throw new BadRequestException('Khong tim thay token cua Page nay. Vui long dong bo lai Facebook token.');

    const res = await fetch(`${GRAPH}/me/messages?access_token=${encodeURIComponent(page.token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: conversation.psid },
        messaging_type: 'RESPONSE',
        message: { text: body },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new BadRequestException(facebookError(data));

    await this.prisma.facebookMessage.create({
      data: {
        companyId,
        conversationId: conversation.id,
        facebookMid: data.message_id || null,
        direction: 'OUTBOUND',
        senderId: conversation.pageId,
        senderName: user.email,
        text: body,
        sentByUserId: user.id,
      },
    });
    await this.prisma.facebookConversation.update({
      where: { id: conversation.id },
      data: {
        status: 'REPLIED',
        needsHuman: false,
        lastMessage: body,
        lastMessageAt: new Date(),
        assignedUserId: user.id,
      },
    });
    return { ok: true };
  }

  verifyWebhook(mode: string, token: string, challenge: string) {
    const expected = this.config.get<string>('FACEBOOK_WEBHOOK_VERIFY_TOKEN') || 'vincons-cskh';
    if (mode === 'subscribe' && token === expected) return challenge;
    throw new ForbiddenException('Sai verify token Facebook webhook.');
  }

  async receiveWebhook(payload: any) {
    for (const entry of payload?.entry || []) {
      const pageId = String(entry.id || '').trim();
      if (!pageId) continue;
      const integrations = await this.prisma.integrationCredential.findMany({
        where: { provider: IntegrationProvider.FACEBOOK, isActive: true },
      });
      for (const credential of integrations) {
        const companyId = credential.companyId;
        const page = await this.pageFor(companyId, pageId);
        if (!page) continue;
        for (const event of entry.messaging || []) {
          if (!event.message) continue;
          const isEcho = Boolean(event.message?.is_echo) || event.sender?.id === pageId;
          if (isEcho) {
            await this.upsertOutboundMessage(companyId, page, {
              psid: event.recipient?.id,
              mid: event.message?.mid,
              text: event.message?.text || '',
              attachments: event.message?.attachments || null,
              createdAt: event.timestamp ? new Date(event.timestamp) : new Date(),
            });
          } else {
            const inbound = await this.upsertInboundMessage(companyId, page, {
              psid: event.sender?.id,
              mid: event.message?.mid,
              text: event.message?.text || '',
              attachments: event.message?.attachments || null,
              createdAt: event.timestamp ? new Date(event.timestamp) : new Date(),
            });
            await this.sendBotReplyIfNeeded(companyId, page, inbound, { allowOld: true });
          }
        }
      }
    }
    return { ok: true };
  }
}
