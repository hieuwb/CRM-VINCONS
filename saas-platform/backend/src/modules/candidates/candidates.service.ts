import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { RequestUser } from '../../common/request-user';
import { requireCompanyId } from '../../common/company-scope';
import { CandidatesRepository } from './candidates.repository';

@Injectable()
export class CandidatesService {
  constructor(private readonly repo: CandidatesRepository) {}

  list(user: RequestUser, query?: { status?: any; search?: string }) {
    return this.repo.list(requireCompanyId(user), query);
  }

  async detail(user: RequestUser, id: string) {
    const row = await this.repo.getById(requireCompanyId(user), id);
    if (!row) throw new NotFoundException('Candidate not found.');
    return row;
  }

  async update(user: RequestUser, id: string, version: number, data: any) {
    const companyId = requireCompanyId(user);
    const result = await this.repo.updateWithVersion(companyId, id, version, data);
    if (result.count === 0) {
      throw new ConflictException('Candidate was changed by another user. Reload before saving.');
    }
    return this.detail(user, id);
  }
}
