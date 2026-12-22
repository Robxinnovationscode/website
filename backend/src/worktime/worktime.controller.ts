import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, ROLES } from '../common/constants';

class StartWorkDto {
  @IsOptional() @IsString() projectId?: string;
  @IsOptional() @IsString() taskId?: string;
  @IsOptional() @IsString() notes?: string;
}

@Controller('work-sessions')
export class WorktimeController {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
  ) {}

  @Get('my')
  async mySummary(@CurrentUser() user: AuthUser) {
    const sessions = await this.prisma.workSession.findMany({
      where: { userId: user.id },
      include: { breaks: true },
      orderBy: { startedAt: 'desc' },
      take: 40,
    });
    const active = sessions.find((s) => s.status === 'ACTIVE' || s.status === 'PAUSED') || null;
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todaySeconds = sessions
      .filter((s) => s.startedAt.toISOString().startsWith(todayPrefix))
      .reduce((acc, s) => acc + s.totalSeconds, 0);
    const weekAgo = new Date(Date.now() - 7 * 86400000);
    const weekSeconds = sessions
      .filter((s) => s.startedAt >= weekAgo)
      .reduce((acc, s) => acc + s.totalSeconds, 0);

    return { active, sessions, todaySeconds, weekSeconds };
  }

  @Post('start')
  async start(@Body() dto: StartWorkDto, @CurrentUser() user: AuthUser) {
    const open = await this.prisma.workSession.findFirst({
      where: { userId: user.id, status: { in: ['ACTIVE', 'PAUSED'] } },
    });
    if (open) throw new BadRequestException('You already have an active work session.');

    const session = await this.prisma.workSession.create({
      data: {
        userId: user.id,
        projectId: dto.projectId || null,
        taskId: dto.taskId || null,
        notes: dto.notes || '',
        status: 'ACTIVE',
      },
    });
    this.excel.scheduleSync('work_session_started');
    return session;
  }

  @Post('pause')
  async pause(@CurrentUser() user: AuthUser) {
    const open = await this.prisma.workSession.findFirst({
      where: { userId: user.id, status: 'ACTIVE' },
    });
    if (!open) throw new BadRequestException('No active session to pause.');

    await this.prisma.workSessionBreak.create({ data: { sessionId: open.id } });
    const updated = await this.prisma.workSession.update({
      where: { id: open.id },
      data: { status: 'PAUSED' },
    });
    this.excel.scheduleSync('work_session_paused');
    return updated;
  }

  @Post('resume')
  async resume(@CurrentUser() user: AuthUser) {
    const open = await this.prisma.workSession.findFirst({
      where: { userId: user.id, status: 'PAUSED' },
    });
    if (!open) throw new BadRequestException('No paused session to resume.');

    const openBreak = await this.prisma.workSessionBreak.findFirst({
      where: { sessionId: open.id, endedAt: null },
      orderBy: { startedAt: 'desc' },
    });
    let addedPause = 0;
    const now = new Date();
    if (openBreak) {
      addedPause = Math.max(0, Math.round((now.getTime() - openBreak.startedAt.getTime()) / 1000));
      await this.prisma.workSessionBreak.update({
        where: { id: openBreak.id },
        data: { endedAt: now },
      });
    }
    const updated = await this.prisma.workSession.update({
      where: { id: open.id },
      data: { status: 'ACTIVE', pausedSeconds: { increment: addedPause } },
    });
    this.excel.scheduleSync('work_session_resumed');
    return updated;
  }

  @Post('end')
  async end(@CurrentUser() user: AuthUser) {
    const open = await this.prisma.workSession.findFirst({
      where: { userId: user.id, status: { in: ['ACTIVE', 'PAUSED'] } },
    });
    if (!open) throw new BadRequestException('No active session to end.');

    const now = new Date();
    let extraPause = 0;
    const openBreak = await this.prisma.workSessionBreak.findFirst({
      where: { sessionId: open.id, endedAt: null },
      orderBy: { startedAt: 'desc' },
    });
    if (openBreak) {
      extraPause = Math.max(0, Math.round((now.getTime() - openBreak.startedAt.getTime()) / 1000));
      await this.prisma.workSessionBreak.update({
        where: { id: openBreak.id },
        data: { endedAt: now },
      });
    }

    const totalPaused = open.pausedSeconds + extraPause;
    const elapsed = Math.max(0, Math.round((now.getTime() - open.startedAt.getTime()) / 1000));
    const totalSeconds = Math.max(0, elapsed - totalPaused);

    const completed = await this.prisma.workSession.update({
      where: { id: open.id },
      data: {
        status: 'COMPLETED',
        endedAt: now,
        pausedSeconds: totalPaused,
        totalSeconds,
      },
    });
    this.excel.scheduleSync('work_session_ended');
    return completed;
  }

  @Get('admin')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  async adminSummary() {
    const sessions = await this.prisma.workSession.findMany({
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            employeeProfile: { select: { employeeCode: true, designation: true } },
          },
        },
      },
      orderBy: { startedAt: 'desc' },
      take: 150,
    });
    return sessions;
  }
}
