import { ConflictException, Injectable } from '@nestjs/common';
import { LockStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CandidateLockService {
  constructor(private readonly prisma: PrismaService) {}

  async acquire(companyId: string, candidateId: string, userId: string) {
    const now = new Date();
    const active = await this.prisma.candidateLock.findFirst({
      where: {
        companyId,
        candidateId,
        status: LockStatus.ACTIVE,
        expiresAt: { gt: now },
        NOT: { userId },
      },
    });

    if (active) {
      throw new ConflictException('This candidate is being edited by another recruiter.');
    }

    return this.prisma.candidateLock.create({
      data: {
        companyId,
        candidateId,
        userId,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });
  }
}
