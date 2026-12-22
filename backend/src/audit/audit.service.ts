import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';

@Injectable()
export class AuditService {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
  ) {}

  async logActivity(params: {
    projectId?: string;
    actorId?: string;
    entityType: string;
    entityId: string;
    action: string;
    description: string;
  }) {
    await this.prisma.activityLog.create({
      data: {
        projectId: params.projectId || null,
        actorId: params.actorId || null,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        description: params.description,
      },
    });
    this.excel.scheduleSync(`activity:${params.action}`);
  }

  async logAudit(params: {
    actorId?: string;
    actorEmail?: string;
    action: string;
    targetType: string;
    targetId?: string;
    metadata?: Record<string, any>;
    ipAddress?: string;
  }) {
    await this.prisma.auditLog.create({
      data: {
        actorId: params.actorId || null,
        actorEmail: params.actorEmail || '',
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId || '',
        metadata: JSON.stringify(params.metadata || {}),
        ipAddress: params.ipAddress || '',
      },
    });
    this.excel.scheduleSync(`audit:${params.action}`);
  }
}
