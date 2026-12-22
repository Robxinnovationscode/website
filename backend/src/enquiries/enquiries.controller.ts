import { Body, Controller, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, ROLES } from '../common/constants';

class CreateEnquiryDto {
  @IsString() name: string;
  @IsEmail() email: string;
  @IsString() phone: string;
  @IsOptional() @IsString() company?: string;
  @IsOptional() @IsString() interest?: string;
  @IsOptional() @IsString() timeline?: string;
  @IsString() details: string;
}

class UpdateEnquiryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() assignedToId?: string | null;
  @IsOptional() @IsString() remarks?: string;
}

@Controller('enquiries')
export class EnquiriesController {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  @Public()
  @Post()
  async submitPublic(@Body() dto: CreateEnquiryDto) {
    const count = await this.prisma.enquiry.count();
    const enquiryCode = `SR-ENQ-${String(count + 1).padStart(4, '0')}`;

    const enquiry = await this.prisma.enquiry.create({
      data: {
        enquiryCode,
        name: dto.name.trim(),
        email: dto.email.trim().toLowerCase(),
        phone: dto.phone.trim(),
        company: dto.company?.trim() || '',
        interest: dto.interest?.trim() || 'General enquiry',
        timeline: dto.timeline?.trim() || '',
        details: dto.details.trim(),
        status: 'NEW',
        source: 'PUBLIC_WEBSITE',
      },
    });

    await this.notifications.sendOrLogEmail({
      eventType: 'ENQUIRY_RECEIVED',
      recipient: this.notifications.getCompanyEmail(),
      cc: 'contact@standalonerobotics.in',
      subject: `[New Enquiry ${enquiryCode}] ${enquiry.interest} — ${enquiry.name}`,
      body: `Name: ${enquiry.name}\nCompany: ${enquiry.company}\nEmail: ${enquiry.email}\nPhone: ${enquiry.phone}\nInterest: ${enquiry.interest}\nTimeline: ${enquiry.timeline}\n\nDetails:\n${enquiry.details}`,
    });

    await this.audit.logActivity({
      entityType: 'ENQUIRY',
      entityId: enquiry.id,
      action: 'ENQUIRY_RECEIVED',
      description: `Public enquiry ${enquiryCode} received from ${enquiry.name} (${enquiry.interest})`,
    });

    // Notify CEO in-app
    const ceo = await this.prisma.user.findFirst({
      where: { userRoles: { some: { role: { name: ROLES.CEO } } } },
    });
    if (ceo) {
      await this.notifications.notifyUser({
        userId: ceo.id,
        eventType: 'ENQUIRY_RECEIVED',
        title: `New enquiry ${enquiryCode}`,
        message: `${enquiry.name} submitted a ${enquiry.interest} enquiry.`,
        linkPath: '/admin/enquiries',
      });
    }

    this.excel.scheduleSync('public_enquiry');

    return {
      ok: true,
      enquiryCode: enquiry.enquiryCode,
      status: enquiry.status,
      message: `Thank you! Your enquiry (${enquiryCode}) has been saved and acknowledged.`,
    };
  }

  @Get()
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  list() {
    return this.prisma.enquiry.findMany({
      include: { assignedTo: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch(':id')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateEnquiryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const existing = await this.prisma.enquiry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Enquiry not found.');

    const updated = await this.prisma.enquiry.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId } : {}),
        ...(dto.remarks !== undefined ? { remarks: dto.remarks } : {}),
      },
    });
    await this.audit.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'ENQUIRY_UPDATED',
      targetType: 'ENQUIRY',
      targetId: existing.enquiryCode,
      metadata: dto,
    });
    this.excel.scheduleSync('enquiry_updated');
    return updated;
  }
}
