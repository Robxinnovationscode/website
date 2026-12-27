import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as ExcelJS from 'exceljs';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { DriveService } from '../drive/drive.service';

export interface CertSheetRow {
  serialNumber: number;
  certificateId: string;
  verificationCode: string;
  recipientName: string;
  startDate: string;
  endDate: string;
  generatedDate: string;
  status: string;
}

const HEADERS = [
  'Serial Number',
  'Certificate ID',
  'Verification Code',
  'Recipient Name',
  'Start Date',
  'End Date',
  'Generated Date',
  'Status',
];

@Injectable()
export class CertificatesStoreService {
  private readonly logger = new Logger(CertificatesStoreService.name);
  private writeChain: Promise<any> = Promise.resolve();

  constructor(
    private config: ConfigService,
    private drive: DriveService,
  ) {}

  getMode(): 'google_drive_xlsx' | 'local_xlsx' {
    const mode = this.config.get<string>('CERT_STORAGE_MODE') || 'local_xlsx';
    return mode === 'google_drive_xlsx' ? 'google_drive_xlsx' : 'local_xlsx';
  }

  getLocalWorkbookPath(): string {
    const configured = this.config.get<string>('CERT_EXCEL_PATH');
    if (configured) {
      return path.resolve(process.cwd(), configured);
    }
    return path.join(this.drive.getRootDir(), 'Database', 'Certificates_Registry.xlsx');
  }

  getConfigSummary() {
    const mode = this.getMode();
    return {
      mode,
      localPath: 'drive/Database/Certificates_Registry.xlsx',
      googleDriveFileId: this.config.get<string>('GOOGLE_CERT_FILE_ID') || null,
      googleConfigured: Boolean(
        this.config.get<string>('GOOGLE_CERT_FILE_ID') &&
          this.config.get<string>('GOOGLE_SERVICE_ACCOUNT_JSON'),
      ),
    };
  }

  private async getGoogleAccessToken(): Promise<string> {
    const rawJson = this.config.get<string>('GOOGLE_SERVICE_ACCOUNT_JSON');
    if (!rawJson) {
      throw new InternalServerErrorException(
        'GOOGLE_SERVICE_ACCOUNT_JSON is not configured for Google Drive certificate storage.',
      );
    }
    let creds: { client_email: string; private_key: string; token_uri?: string };
    try {
      creds = rawJson.trim().startsWith('{')
        ? JSON.parse(rawJson)
        : JSON.parse(fs.readFileSync(path.resolve(process.cwd(), rawJson), 'utf8'));
    } catch {
      throw new InternalServerErrorException('Invalid GOOGLE_SERVICE_ACCOUNT_JSON format.');
    }

    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(
      JSON.stringify({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/drive',
        aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
        exp: now + 3600,
        iat: now,
      }),
    ).toString('base64url');

    const sign = crypto.createSign('RSA-SHA256');
    sign.update(`${header}.${claim}`);
    const signature = sign.sign(creds.private_key, 'base64url');
    const assertion = `${header}.${claim}.${signature}`;

    const res = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new InternalServerErrorException(`Google OAuth failed: ${txt}`);
    }
    const data: any = await res.json();
    return data.access_token;
  }

  private async loadWorkbook(): Promise<{ wb: ExcelJS.Workbook; sheet: ExcelJS.Worksheet }> {
    const wb = new ExcelJS.Workbook();
    if (this.getMode() === 'google_drive_xlsx') {
      const fileId = this.config.get<string>('GOOGLE_CERT_FILE_ID');
      if (!fileId) {
        throw new InternalServerErrorException('GOOGLE_CERT_FILE_ID is not configured.');
      }
      const token = await this.getGoogleAccessToken();
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!res.ok) {
        throw new InternalServerErrorException(
          `Failed to download certificate Excel file from Google Drive (${res.status}).`,
        );
      }
      const buf = Buffer.from(await res.arrayBuffer());
      await wb.xlsx.load(buf as any);
    } else {
      const filePath = this.getLocalWorkbookPath();
      if (fs.existsSync(filePath)) {
        await wb.xlsx.readFile(filePath);
      } else {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        const ws = wb.addWorksheet('Certificates');
        ws.columns = [
          { header: HEADERS[0], width: 15 },
          { header: HEADERS[1], width: 20 },
          { header: HEADERS[2], width: 20 },
          { header: HEADERS[3], width: 30 },
          { header: HEADERS[4], width: 14 },
          { header: HEADERS[5], width: 14 },
          { header: HEADERS[6], width: 16 },
          { header: HEADERS[7], width: 12 },
        ];
        ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
        ws.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: '0F2747' },
        };
      }
    }

    let sheet = wb.getWorksheet('Certificates') || wb.worksheets[0];
    if (!sheet) {
      sheet = wb.addWorksheet('Certificates');
      sheet.addRow(HEADERS);
    }
    return { wb, sheet };
  }

  private async saveWorkbook(wb: ExcelJS.Workbook): Promise<void> {
    if (this.getMode() === 'google_drive_xlsx') {
      const fileId = this.config.get<string>('GOOGLE_CERT_FILE_ID')!;
      const token = await this.getGoogleAccessToken();
      const buffer = await wb.xlsx.writeBuffer();
      const res = await fetch(
        `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
          body: buffer as any,
        },
      );
      if (!res.ok) {
        const txt = await res.text();
        throw new InternalServerErrorException(
          `Failed to save certificate record to Google Drive Excel (${res.status}): ${txt}`,
        );
      }
      return;
    }

    const filePath = this.getLocalWorkbookPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${Date.now()}.tmp`;
    await wb.xlsx.writeFile(tmp);
    try {
      fs.renameSync(tmp, filePath);
    } catch (err: any) {
      fs.rmSync(tmp, { force: true });
      throw new InternalServerErrorException(
        `Could not write ${path.basename(filePath)} (close Microsoft Excel if open): ${err.message}`,
      );
    }
  }

  async appendRecord(row: CertSheetRow): Promise<void> {
    const task = this.writeChain.then(async () => {
      const { wb, sheet } = await this.loadWorkbook();

      // Check existing rows for duplicates before appending
      sheet.eachRow((r, rowNumber) => {
        if (rowNumber === 1) return;
        const existingId = String(r.getCell(2).value || '').trim().toUpperCase();
        const existingCode = String(r.getCell(3).value || '').trim().toUpperCase();
        if (
          existingId === row.certificateId.toUpperCase() ||
          existingCode === row.verificationCode.toUpperCase()
        ) {
          throw new InternalServerErrorException('Duplicate Certificate ID or Verification Code detected in Excel.');
        }
      });

      sheet.addRow([
        row.serialNumber,
        row.certificateId,
        row.verificationCode,
        row.recipientName,
        row.startDate,
        row.endDate,
        row.generatedDate,
        row.status,
      ]);

      await this.saveWorkbook(wb);
      this.logger.log(`Appended certificate ${row.certificateId} to ${this.getMode()}`);
    });

    this.writeChain = task.catch(() => {});
    return task;
  }

  async updateStatus(certificateId: string, status: string): Promise<void> {
    const task = this.writeChain.then(async () => {
      const { wb, sheet } = await this.loadWorkbook();
      let updated = false;
      sheet.eachRow((r, rowNumber) => {
        if (rowNumber === 1) return;
        const cellId = String(r.getCell(2).value || '').trim().toUpperCase();
        if (cellId === certificateId.toUpperCase()) {
          r.getCell(8).value = status;
          updated = true;
        }
      });
      if (updated) {
        await this.saveWorkbook(wb);
      }
    });
    this.writeChain = task.catch(() => {});
    return task;
  }
}
