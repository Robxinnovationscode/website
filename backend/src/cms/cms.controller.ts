import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { AuditService } from '../audit/audit.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, ROLES } from '../common/constants';

class UpdateCmsDto {
  @IsString() title: string;
  @IsString() payloadJson: string;
}

@Controller('cms')
export class CmsController {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
    private audit: AuditService,
  ) {}

  @Public()
  @Get('public')
  async publicContent() {
    const [sections, caseStudies] = await Promise.all([
      this.prisma.websiteContent.findMany({ orderBy: { sectionKey: 'asc' } }),
      this.prisma.project.findMany({
        where: { visibility: 'PUBLIC_CANDIDATE', status: 'COMPLETED' },
        select: {
          projectCode: true,
          title: true,
          category: true,
          description: true,
          objectives: true,
        },
      }),
    ]);

    const mapped: Record<string, any> = {};
    for (const s of sections) {
      try {
        mapped[s.sectionKey] = { title: s.title, data: JSON.parse(s.payloadJson) };
      } catch {
        mapped[s.sectionKey] = { title: s.title, data: {} };
      }
    }
    return { sections: mapped, publishedProjects: caseStudies };
  }

  @Get()
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  listAll() {
    return this.prisma.websiteContent.findMany({ orderBy: { sectionKey: 'asc' } });
  }

  @Put(':sectionKey')
  @Roles(ROLES.CEO, ROLES.HR)
  async upsertSection(
    @Param('sectionKey') sectionKey: string,
    @Body() dto: UpdateCmsDto,
    @CurrentUser() user: AuthUser,
  ) {
    // Validate JSON string
    JSON.parse(dto.payloadJson);
    const saved = await this.prisma.websiteContent.upsert({
      where: { sectionKey },
      update: { title: dto.title, payloadJson: dto.payloadJson, updatedBy: user.email },
      create: { sectionKey, title: dto.title, payloadJson: dto.payloadJson, updatedBy: user.email },
    });
    await this.audit.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'CMS_UPDATED',
      targetType: 'WEBSITE_CONTENT',
      targetId: sectionKey,
    });
    this.excel.scheduleSync('cms_updated');
    return saved;
  }
}
