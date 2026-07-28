import { UserRole } from '@prisma/client';

export interface RequestUser {
  id: string;
  companyId: string | null;
  role: UserRole;
  email: string;
}
