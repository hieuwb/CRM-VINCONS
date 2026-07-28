import { Injectable } from '@nestjs/common';
import { CandidateStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CandidatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(companyId: string, query?: { status?: CandidateStatus; search?: string }) {
    const where: Prisma.CandidateWhereInput = {
      companyId,
      deletedAt: null,
      ...(query?.status ? { status: query.status } : {}),
      ...(query?.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search } },
              { cccd: { contains: query.search } },
              { employeeCode: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.prisma.candidate.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
  }

  getById(companyId: string, id: string) {
    return this.prisma.candidate.findFirst({
      where: { id, companyId, deletedAt: null },
      include: {
        comments: { orderBy: { createdAt: 'desc' }, take: 50 },
        callLogs: { orderBy: { calledAt: 'desc' }, take: 50 },
        timeline: { orderBy: { createdAt: 'desc' }, take: 100 },
        files: true,
      },
    });
  }

  updateWithVersion(companyId: string, id: string, version: number, data: Prisma.CandidateUpdateInput) {
    return this.prisma.candidate.updateMany({
      where: { id, companyId, version, deletedAt: null },
      data: { ...data, version: { increment: 1 } },
    });
  }
}
