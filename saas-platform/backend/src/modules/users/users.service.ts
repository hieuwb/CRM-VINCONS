import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestUser } from '../../common/request-user';

type CreateUserInput = {
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
};

type UpdateUserInput = {
  fullName?: string;
  role?: UserRole;
  isActive?: boolean;
  newPassword?: string;
};

const OWNER_MANAGED_ROLES = new Set<UserRole>([UserRole.LEADER, UserRole.RECRUITER]);

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private assertOwner(user: RequestUser) {
    if (user.role !== UserRole.COMPANY_OWNER) {
      throw new ForbiddenException('Chi chu cong ty moi duoc quan ly nhan su trong cong ty.');
    }
    if (!user.companyId) {
      throw new ForbiddenException('Tai khoan chua duoc gan vao cong ty.');
    }
  }

  private assertOwnerManagedRole(role: UserRole) {
    if (!OWNER_MANAGED_ROLES.has(role)) {
      throw new ForbiddenException('Chu cong ty chi duoc tao Leader hoac Recruiter.');
    }
  }

  private publicUser(user: any) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async list(user: RequestUser) {
    this.assertOwner(user);
    const users = await this.prisma.user.findMany({
      where: { companyId: user.companyId },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
    return users.map((item) => this.publicUser(item));
  }

  async create(user: RequestUser, input: CreateUserInput) {
    this.assertOwner(user);
    this.assertOwnerManagedRole(input.role);

    const email = input.email.trim().toLowerCase();
    if (!email || !input.fullName.trim()) {
      throw new BadRequestException('Vui long nhap du email va ho ten.');
    }
    if (input.password.length < 8) {
      throw new BadRequestException('Mat khau toi thieu 8 ky tu.');
    }

    const created = await this.prisma.user.create({
      data: {
        companyId: user.companyId!,
        email,
        fullName: input.fullName.trim(),
        passwordHash: await argon2.hash(input.password),
        role: input.role,
        isActive: true,
      },
    });

    return this.publicUser(created);
  }

  async update(user: RequestUser, id: string, input: UpdateUserInput) {
    this.assertOwner(user);

    const target = await this.prisma.user.findFirst({
      where: { id, companyId: user.companyId },
    });
    if (!target) throw new NotFoundException('Khong tim thay tai khoan trong cong ty.');
    if (target.role === UserRole.COMPANY_OWNER) {
      throw new ForbiddenException('Khong duoc sua tai khoan chu cong ty tai man hinh nay.');
    }
    if (input.role) this.assertOwnerManagedRole(input.role);
    if (input.newPassword && input.newPassword.length < 8) {
      throw new BadRequestException('Mat khau moi toi thieu 8 ky tu.');
    }

    const updated = await this.prisma.user.update({
      where: { id: target.id },
      data: {
        fullName: input.fullName?.trim() || undefined,
        role: input.role,
        isActive: typeof input.isActive === 'boolean' ? input.isActive : undefined,
        passwordHash: input.newPassword ? await argon2.hash(input.newPassword) : undefined,
        refreshTokenHash: input.newPassword ? null : undefined,
      },
    });

    return this.publicUser(updated);
  }
}
