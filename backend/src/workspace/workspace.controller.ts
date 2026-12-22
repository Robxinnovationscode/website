import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, ROLES } from '../common/constants';

class CreateMessageDto {
  @IsOptional() @IsString() channel?: string;
  @IsOptional() @IsString() projectId?: string;
  @IsString() body: string;
  @IsOptional() @IsString() linkUrl?: string;
}

@Controller('workspace')
export class WorkspaceController {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
  ) {}

  @Get('messages')
  listMessages(@Query('channel') channel = 'COMPANY') {
    return this.prisma.workspaceMessage.findMany({
      where: { channel },
      include: {
        author: {
          select: {
            id: true,
            fullName: true,
            accountType: true,
            employeeProfile: { select: { designation: true } },
          },
        },
      },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: 100,
    });
  }

  @Post('messages')
  async postMessage(@Body() dto: CreateMessageDto, @CurrentUser() user: AuthUser) {
    const msg = await this.prisma.workspaceMessage.create({
      data: {
        channel: dto.channel || 'COMPANY',
        projectId: dto.projectId || null,
        authorId: user.id,
        body: dto.body.trim(),
        linkUrl: dto.linkUrl?.trim() || '',
      },
      include: {
        author: {
          select: {
            id: true,
            fullName: true,
            accountType: true,
            employeeProfile: { select: { designation: true } },
          },
        },
      },
    });
    this.excel.scheduleSync('workspace_message');
    return msg;
  }

  @Patch('messages/:id/pin')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR, ROLES.PROJECT_LEADER)
  async togglePin(@Param('id') id: string) {
    const existing = await this.prisma.workspaceMessage.findUnique({ where: { id } });
    if (!existing) return null;
    return this.prisma.workspaceMessage.update({
      where: { id },
      data: { isPinned: !existing.isPinned },
    });
  }
}
