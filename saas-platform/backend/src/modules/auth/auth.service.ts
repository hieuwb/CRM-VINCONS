import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { LicenseStatus, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

type LoginOptions = {
  licenseKey?: string;
  deviceId?: string;
  deviceName?: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private hashLicense(key: string) {
    return createHash('sha256').update(String(key || '').trim().toUpperCase()).digest('hex');
  }

  private isLicenseUsable(license: { status: LicenseStatus; expiresAt: Date | null }) {
    if (license.status !== LicenseStatus.ACTIVE) return false;
    if (license.expiresAt && license.expiresAt.getTime() < Date.now()) return false;
    return true;
  }

  private async verifyLicense(companyId: string, userId: string, opts: LoginOptions) {
    const deviceId = String(opts.deviceId || '').trim();
    if (!deviceId) {
      throw new UnauthorizedException('May nay chua co ma thiet bi de kich hoat ban quyen.');
    }

    const existing = await this.prisma.licenseActivation.findUnique({
      where: { companyId_deviceId: { companyId, deviceId } },
      include: { license: true },
    });

    if (existing?.isActive && this.isLicenseUsable(existing.license)) {
      await this.prisma.licenseActivation.update({
        where: { id: existing.id },
        data: {
          userId,
          deviceName: opts.deviceName || existing.deviceName,
          lastSeenAt: new Date(),
        },
      });
      return existing.license;
    }

    const licenseKey = String(opts.licenseKey || '').trim();
    if (!licenseKey) {
      throw new UnauthorizedException('Vui long nhap license key de kich hoat phan mem tren may nay.');
    }

    const license = await this.prisma.licenseKey.findUnique({
      where: { keyHash: this.hashLicense(licenseKey) },
      include: {
        activations: { where: { isActive: true }, select: { id: true } },
      },
    });

    if (!license || license.companyId !== companyId || !this.isLicenseUsable(license)) {
      throw new UnauthorizedException('License key khong dung, da het han hoac khong thuoc cong ty nay.');
    }

    if (!existing && license.activations.length >= license.seatLimit) {
      throw new UnauthorizedException('License da het so luong may duoc kich hoat.');
    }

    if (existing) {
      return this.prisma.licenseActivation.update({
        where: { id: existing.id },
        data: {
          licenseId: license.id,
          userId,
          deviceName: opts.deviceName || existing.deviceName,
          isActive: true,
          lastSeenAt: new Date(),
        },
      }).then(() => license);
    }

    await this.prisma.licenseActivation.create({
      data: {
        companyId,
        licenseId: license.id,
        userId,
        deviceId,
        deviceName: opts.deviceName || '',
      },
    });
    return license;
  }

  async login(email: string, password: string, opts: LoginOptions = {}) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      include: { company: true },
    });

    if (!user || !user.isActive) throw new UnauthorizedException('Email hoac mat khau khong dung.');

    const ok = await argon2.verify(user.passwordHash, password);
    if (!ok) throw new UnauthorizedException('Email hoac mat khau khong dung.');

    let licenseInfo: any = null;
    if (user.role !== UserRole.SUPER_ADMIN) {
      if (!user.companyId) throw new UnauthorizedException('Tai khoan chua duoc gan vao cong ty.');
      const license = await this.verifyLicense(user.companyId, user.id, opts);
      licenseInfo = {
        prefix: license.keyPrefix,
        expiresAt: license.expiresAt,
        seatLimit: license.seatLimit,
      };
    }

    const tokens = await this.issueTokens(user.id);
    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        companyId: user.companyId,
        companyName: user.company?.name || null,
      },
      license: licenseInfo,
    };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw new UnauthorizedException('Invalid account.');

    const ok = await argon2.verify(user.passwordHash, currentPassword);
    if (!ok) throw new UnauthorizedException('Current password is not correct.');

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await argon2.hash(newPassword),
        refreshTokenHash: null,
      },
    });

    return { ok: true };
  }

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      return this.issueTokens(payload.sub);
    } catch {
      throw new UnauthorizedException('Phien dang nhap da het han. Vui long dang nhap lai.');
    }
  }

  async issueTokens(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw new UnauthorizedException('Invalid account.');

    const payload = {
      sub: user.id,
      companyId: user.companyId,
      role: user.role,
      email: user.email,
    };

    return {
      accessToken: await this.jwt.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_TTL') || '15m',
      }),
      refreshToken: await this.jwt.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get<string>('JWT_REFRESH_TTL') || '30d',
      }),
    };
  }
}
