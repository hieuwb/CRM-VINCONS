import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationProvider } from '@prisma/client';
import { createHash } from 'crypto';
import { requireCompanyId } from '../../common/company-scope';
import { RequestUser } from '../../common/request-user';
import { PrismaService } from '../../prisma/prisma.service';
import { SecretBox } from './secret-box';

@Injectable()
export class IntegrationsService {
  private readonly box: SecretBox;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    const rawKey = config.getOrThrow<string>('ENCRYPTION_MASTER_KEY');
    const decoded = Buffer.from(rawKey, 'base64');
    const key = decoded.length === 32 ? decoded : createHash('sha256').update(rawKey).digest();
    this.box = new SecretBox(key);
  }

  async saveSecret(user: RequestUser, provider: IntegrationProvider, secret: string, metadata?: object) {
    const companyId = requireCompanyId(user);
    return this.prisma.integrationCredential.upsert({
      where: {
        companyId_provider_displayName: {
          companyId,
          provider,
          displayName: provider,
        },
      },
      create: {
        companyId,
        provider,
        displayName: provider,
        encryptedSecret: this.box.encrypt(secret),
        metadata: metadata || {},
      },
      update: {
        encryptedSecret: this.box.encrypt(secret),
        metadata: metadata || {},
        lastStatus: 'Chua kiem tra',
      },
    });
  }

  async saveCompanySecret(companyId: string, provider: IntegrationProvider, secret: string, metadata?: object) {
    return this.prisma.integrationCredential.upsert({
      where: {
        companyId_provider_displayName: {
          companyId,
          provider,
          displayName: provider,
        },
      },
      create: {
        companyId,
        provider,
        displayName: provider,
        encryptedSecret: this.box.encrypt(secret),
        metadata: metadata || {},
        lastStatus: 'Da luu',
      },
      update: {
        encryptedSecret: this.box.encrypt(secret),
        metadata: metadata || {},
        lastStatus: 'Da luu',
        lastCheckedAt: new Date(),
      },
    });
  }

  async readCompanySecret(companyId: string, provider: IntegrationProvider) {
    const credential = await this.prisma.integrationCredential.findFirst({
      where: { companyId, provider, isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (!credential) return null;
    return {
      id: credential.id,
      secret: this.box.decrypt(credential.encryptedSecret),
      metadata: credential.metadata,
      lastStatus: credential.lastStatus,
      lastCheckedAt: credential.lastCheckedAt,
    };
  }
}
