import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';

@Injectable()
export class FilesService {
  constructor(private readonly config: ConfigService) {}

  async saveCompanyFile(companyId: string, category: string, fileName: string, buffer: Buffer) {
    const root = this.config.get<string>('STORAGE_ROOT') || '/storage';
    const safeCategory = category.replace(/[^a-z0-9_-]/gi, '').toLowerCase();
    const dir = join(root, `company_${companyId}`, safeCategory);
    await mkdir(dir, { recursive: true });
    const path = join(dir, fileName);
    await writeFile(path, buffer);
    return path.replace(root, '').replace(/\\/g, '/');
  }
}
