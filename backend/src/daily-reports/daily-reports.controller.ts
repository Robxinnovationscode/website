import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, isAdminOrHr } from '../common/constants';

class CreateDailyReportDto {
  @IsOptional() @IsString() projectId?: string;
  @IsOptional() @IsString() taskId?: string;
  @IsOptional() @IsString() reportDate?: string;
  @IsString() completedWork: string;
  @IsOptional() @IsString() progressNotes?: string;
  @IsOptional() @IsString() blockers?: string;
  @IsOptional() @IsString() pendingWork?: string;
  @IsOptional() @IsString() plannedNext?: string;
}

@Controller('daily-reports')
export class DailyReportsController {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
    private audit: AuditService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('mine') mine?: string) {
    const where =
      mine === 'true' || !isAdminOrHr(user) ? { userId: user.id } : {};
    return this.prisma.dailyReport.findMany({
      where,
      include: { user: { select: { id: true, fullName: true, email: true, accountType: true } } },
      orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
      take: 100,
    });
  }

  @Post()
  async create(@Body() dto: CreateDailyReportDto, @CurrentUser() user: AuthUser) {
    const reportDate = dto.reportDate || new Date().toISOString().slice(0, 10);
    const created = await this.prisma.dailyReport.create({
      data: {
        userId: user.id,
        projectId: dto.projectId || null,
        taskId: dto.taskId || null,
        reportDate,
        completedWork: dto.completedWork.trim(),
        progressNotes: dto.progressNotes?.trim() || '',
        blockers: dto.blockers?.trim() || '',
        pendingWork: dto.pendingWork?.trim() || '',
        plannedNext: dto.plannedNext?.trim() || '',
      },
    });
    await this.audit.logActivity({
      projectId: dto.projectId || undefined,
      actorId: user.id,
      entityType: 'DAILY_REPORT',
      entityId: created.id,
      action: 'DAILY_REPORT_SUBMITTED',
      description: `${user.fullName} submitted daily work report for ${reportDate}`,
    });
    this.excel.scheduleSync('daily_report');
    return created;
  }
}
