import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { AuthUser } from '../common/constants';
import { CertificatesStoreService } from './certificates-store.service';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

@Injectable()
export class CertificatesService {
  constructor(
    private prisma: PrismaService,
    private store: CertificatesStoreService,
    private audit: AuditService,
    private excel: ExcelSyncService,
    private config: ConfigService,
  ) {}

  private randomSegment(len: number): string {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    return out;
  }

  private async nextIdentifiers(): Promise<{
    serialNumber: number;
    certificateId: string;
    verificationCode: string;
  }> {
    const last = await this.prisma.certificateRecord.findFirst({
      orderBy: { serialNumber: 'desc' },
      select: { serialNumber: true },
    });
    const serialNumber = (last?.serialNumber || 0) + 1;
    const year = new Date().getFullYear();
    const certificateId = `SR-${year}-${String(serialNumber).padStart(6, '0')}`;

    for (let attempt = 0; attempt < 10; attempt++) {
      const verificationCode = `SRV-${this.randomSegment(4)}-${this.randomSegment(4)}`;
      const exists = await this.prisma.certificateRecord.findUnique({
        where: { verificationCode },
      });
      if (!exists) {
        return { serialNumber, certificateId, verificationCode };
      }
    }
    throw new Error('Could not generate a unique verification code.');
  }

  getPublicVerifyUrl(certificateId: string): string {
    const base = (
      this.config.get<string>('PUBLIC_PORTAL_URL') || 'https://www.standalonerobotics.in'
    ).replace(/\/$/, '');
    return `${base}/verify/${encodeURIComponent(certificateId)}`;
  }

  async generate(
    dto: { recipientName: string; startDate: string; endDate: string },
    actor: AuthUser,
  ) {
    const recipientName = dto.recipientName.trim();
    if (!recipientName) {
      throw new BadRequestException('Recipient full name is required.');
    }
    if (!dto.startDate || !dto.endDate) {
      throw new BadRequestException('Start date and end date are required.');
    }
    if (dto.endDate < dto.startDate) {
      throw new BadRequestException('End date cannot be earlier than start date.');
    }

    const { serialNumber, certificateId, verificationCode } =
      await this.nextIdentifiers();
    const generatedDate = new Date().toISOString().slice(0, 10);

    // Critical requirement: save to the Excel spreadsheet FIRST before confirming success
    await this.store.appendRecord({
      serialNumber,
      certificateId,
      verificationCode,
      recipientName,
      startDate: dto.startDate,
      endDate: dto.endDate,
      generatedDate,
      status: 'ACTIVE',
    });

    const record = await this.prisma.certificateRecord.create({
      data: {
        serialNumber,
        certificateId,
        verificationCode,
        recipientName,
        startDate: dto.startDate,
        endDate: dto.endDate,
        generatedDate,
        status: 'ACTIVE',
        createdById: actor.id,
      },
    });

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CERTIFICATE_GENERATED',
      targetType: 'CERTIFICATE',
      targetId: certificateId,
      metadata: { serialNumber, recipientName, verificationCode },
    });
    await this.audit.logActivity({
      actorId: actor.id,
      entityType: 'CERTIFICATE',
      entityId: record.id,
      action: 'CERTIFICATE_GENERATED',
      description: `Generated certificate ${certificateId} (${verificationCode}) for ${recipientName}`,
    });
    this.excel.scheduleSync('certificate_generated');

    return {
      ...record,
      verifyUrl: this.getPublicVerifyUrl(record.certificateId),
      storage: this.store.getConfigSummary(),
    };
  }

  async listAll() {
    const records = await this.prisma.certificateRecord.findMany({
      orderBy: { serialNumber: 'desc' },
      take: 200,
    });
    return {
      storage: this.store.getConfigSummary(),
      records: records.map((r) => ({
        ...r,
        verifyUrl: this.getPublicVerifyUrl(r.certificateId),
      })),
    };
  }

  async setStatus(id: string, status: 'ACTIVE' | 'REVOKED', actor: AuthUser) {
    const existing = await this.prisma.certificateRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Certificate record not found.');

    await this.store.updateStatus(existing.certificateId, status);
    const updated = await this.prisma.certificateRecord.update({
      where: { id },
      data: { status },
    });

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: status === 'REVOKED' ? 'CERTIFICATE_REVOKED' : 'CERTIFICATE_RESTORED',
      targetType: 'CERTIFICATE',
      targetId: existing.certificateId,
    });
    this.excel.scheduleSync('certificate_status_changed');
    return updated;
  }

  async verifyPublic(query: string) {
    const q = (query || '').trim().toUpperCase();
    if (!q || q.length < 4) {
      throw new BadRequestException('Please enter a valid Certificate ID or Verification Code.');
    }

    const record = await this.prisma.certificateRecord.findFirst({
      where: {
        OR: [{ certificateId: q }, { verificationCode: q }],
      },
      select: {
        certificateId: true,
        recipientName: true,
        startDate: true,
        endDate: true,
        generatedDate: true,
        status: true,
      },
    });

    if (!record) {
      return {
        status: 'NOT_FOUND' as const,
        message: 'No matching certificate record was found in the Standalone Robotics registry.',
      };
    }

    if (record.status === 'REVOKED') {
      return {
        status: 'REVOKED' as const,
        certificate: {
          certificateId: record.certificateId,
          recipientName: record.recipientName,
          startDate: record.startDate,
          endDate: record.endDate,
          issuingOrganization: 'Standalone Robotics',
          certificateStatus: 'Revoked',
        },
      };
    }

    return {
      status: 'VERIFIED' as const,
      certificate: {
        certificateId: record.certificateId,
        recipientName: record.recipientName,
        startDate: record.startDate,
        endDate: record.endDate,
        issuingOrganization: 'Standalone Robotics',
        certificateStatus: 'Active',
      },
    };
  }
}
