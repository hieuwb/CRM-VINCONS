import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { RequestUser } from './request-user';

export function requireCompanyId(user: RequestUser): string {
  if (!user.companyId && user.role !== UserRole.SUPER_ADMIN) {
    throw new ForbiddenException('Account is not assigned to a company.');
  }
  if (!user.companyId) {
    throw new ForbiddenException('Super Admin must select a company before reading company data.');
  }
  return user.companyId;
}

export function assertSameCompany(user: RequestUser, companyId: string) {
  if (user.role === UserRole.SUPER_ADMIN) return;
  if (!user.companyId || user.companyId !== companyId) {
    throw new ForbiddenException('You do not have permission to access this company data.');
  }
}
