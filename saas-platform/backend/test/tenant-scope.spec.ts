import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { assertSameCompany, requireCompanyId } from '../src/common/company-scope';

describe('company scope', () => {
  it('returns company id for normal user', () => {
    expect(requireCompanyId({ id: 'u1', companyId: 'c1', role: UserRole.RECRUITER, email: 'a@b.c' })).toBe('c1');
  });

  it('blocks cross-company access', () => {
    expect(() =>
      assertSameCompany({ id: 'u1', companyId: 'c1', role: UserRole.RECRUITER, email: 'a@b.c' }, 'c2'),
    ).toThrow(ForbiddenException);
  });
});
