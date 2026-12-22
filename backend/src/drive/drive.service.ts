import { Injectable, OnModuleInit, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { sanitizeFolderName } from '../common/constants';

export interface DriveNode {
  name: string;
  path: string; // relative to drive/
  type: 'folder' | 'file';
  sizeBytes?: number;
  modifiedAt?: string;
  children?: DriveNode[];
}

@Injectable()
export class DriveService implements OnModuleInit {
  private rootDir: string;

  constructor(private config: ConfigService) {
    const configured = this.config.get<string>('DRIVE_ROOT') || '../drive';
    this.rootDir = path.resolve(process.cwd(), configured);
  }

  onModuleInit() {
    this.ensureBaseFolders();
  }

  getRootDir(): string {
    return this.rootDir;
  }

  getGoogleDriveFolderId(): string {
    return (
      this.config.get<string>('GOOGLE_DRIVE_FOLDER_ID') ||
      '1kGRzHF3j8uK3nrClCkguEO99FucSf3Cm'
    );
  }

  getGoogleDriveUrl(): string {
    return `https://drive.google.com/drive/folders/${this.getGoogleDriveFolderId()}`;
  }

  ensureBaseFolders() {
    const dirs = [
      'Database',
      'Company Documents/Policies',
      'Company Documents/Templates',
      'Company Documents/Reports',
      'Employees',
      'Internships/Applications',
      'Internships/Submissions',
      'Internships/Certificates',
      'Projects',
      'Clients',
      'Enquiries',
    ];
    for (const rel of dirs) {
      fs.mkdirSync(path.join(this.rootDir, rel), { recursive: true });
    }
  }

  ensureProjectFolders(projectCode: string) {
    const safe = sanitizeFolderName(projectCode);
    for (const sub of ['Documents', 'Submissions', 'Reports']) {
      fs.mkdirSync(path.join(this.rootDir, 'Projects', safe, sub), {
        recursive: true,
      });
    }
  }

  ensureEmployeeFolder(employeeCode: string) {
    const safe = sanitizeFolderName(employeeCode);
    fs.mkdirSync(path.join(this.rootDir, 'Employees', safe, 'Documents'), {
      recursive: true,
    });
  }

  resolveSafe(relativePath: string): string {
    const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
    const full = path.resolve(this.rootDir, normalized);
    if (!full.startsWith(this.rootDir)) {
      throw new BadRequestException('Invalid storage path.');
    }
    return full;
  }

  saveBuffer(
    folderRelative: string,
    originalName: string,
    buffer: Buffer,
    prefix = '',
  ): { storagePath: string; storedName: string; sizeBytes: number } {
    const targetDir = this.resolveSafe(folderRelative);
    fs.mkdirSync(targetDir, { recursive: true });

    const ext = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    const base = path
      .basename(originalName, path.extname(originalName))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 60);
    const tag = prefix ? `${sanitizeFolderName(prefix)}_` : '';
    const storedName = `${tag}${base || 'file'}${ext}`;
    const fullPath = path.join(targetDir, storedName);

    fs.writeFileSync(fullPath, buffer);
    const storagePath = path.relative(this.rootDir, fullPath).replace(/\\/g, '/');

    return {
      storagePath,
      storedName,
      sizeBytes: buffer.length,
    };
  }

  getExcelDbPath(): string {
    return path.join(this.rootDir, 'Database', 'StandaloneRobotics_DB.xlsx');
  }

  listTree(relativeDir = '', maxDepth = 4): DriveNode[] {
    const dir = relativeDir ? this.resolveSafe(relativeDir) : this.rootDir;
    if (!fs.existsSync(dir)) return [];

    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const nodes: DriveNode[] = [];
    for (const entry of entries) {
      if (entry.name.endsWith('.tmp')) continue;
      const fullPath = path.join(dir, entry.name);
      const rel = path.relative(this.rootDir, fullPath).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        nodes.push({
          name: entry.name,
          path: rel,
          type: 'folder',
          children: maxDepth > 1 ? this.listTree(rel, maxDepth - 1) : [],
        });
      } else {
        const stat = fs.statSync(fullPath);
        nodes.push({
          name: entry.name,
          path: rel,
          type: 'file',
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      }
    }
    return nodes;
  }
}
