import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, isExecutive, ROLES } from '../common/constants';

class CreateClientDto {
  @IsString() contactName: string;
  @IsString() companyName: string;
  @IsEmail() email: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() orgDetails?: string;
  @IsOptional() @IsString() enquiryId?: string;
  @IsOptional() @IsString() tempPassword?: string;
}

class AssignProjectDto {
  @IsString() projectId: string;
  @IsOptional() @IsString() scope?: string;
  @IsOptional() @IsBoolean() showTeam?: boolean;
}

class CreateUpdateDto {
  @IsString() clientProjectId: string;
  @IsString() title: string;
  @IsString() summary: string;
  @IsOptional() @IsString() milestoneName?: string;
}

class FeedbackDto {
  @IsString() projectId: string;
  @IsOptional() @IsString() projectUpdateId?: string;
  @IsString() message: string;
  @IsOptional() @IsInt() rating?: number;
}

@Controller('clients')
export class ClientsController {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  @Get()
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  listAll() {
    return this.prisma.client.findMany({
      include: {
        projects: {
          include: {
            updates: { orderBy: { createdAt: 'desc' } },
          },
        },
        invites: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post()
  @Roles(ROLES.CEO, ROLES.COO)
  async create(@Body() dto: CreateClientDto, @CurrentUser() actor: AuthUser) {
    const email = dto.email.trim().toLowerCase();
    const existingClient = await this.prisma.client.findUnique({ where: { email } });
    if (existingClient) throw new BadRequestException('Client with this email already exists.');

    const clientRole = await this.prisma.role.findUnique({ where: { name: ROLES.CLIENT } });
    if (!clientRole) throw new NotFoundException('CLIENT role missing.');

    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          fullName: dto.contactName.trim(),
          passwordHash: await bcrypt.hash(dto.tempPassword || 'ChangeMe@2026', 10),
          accountType: 'CLIENT',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          userRoles: { create: { roleId: clientRole.id } },
        },
      });
    }

    const count = await this.prisma.client.count();
    const clientCode = `SR-CLI-${String(count + 1).padStart(3, '0')}`;

    const client = await this.prisma.client.create({
      data: {
        clientCode,
        userId: user.id,
        contactName: dto.contactName.trim(),
        companyName: dto.companyName.trim(),
        email,
        phone: dto.phone || '',
        orgDetails: dto.orgDetails || '',
        enquiryId: dto.enquiryId || null,
      },
    });

    if (dto.enquiryId) {
      await this.prisma.enquiry.updateMany({
        where: { id: dto.enquiryId },
        data: { status: 'ACCEPTED' },
      });
    }

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CLIENT_CREATED',
      targetType: 'CLIENT',
      targetId: clientCode,
    });
    this.excel.scheduleSync('client_created');
    return client;
  }

  @Post(':clientId/projects')
  @Roles(ROLES.CEO, ROLES.COO)
  async assignProject(
    @Param('clientId') clientId: string,
    @Body() dto: AssignProjectDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const client = await this.prisma.client.findUnique({ where: { id: clientId } });
    if (!client) throw new NotFoundException('Client not found.');

    const project = await this.prisma.project.findUnique({ where: { id: dto.projectId } });
    if (!project) throw new NotFoundException('Project not found.');

    const cp = await this.prisma.clientProject.upsert({
      where: { clientId_projectId: { clientId, projectId: dto.projectId } },
      update: { scope: dto.scope || '', showTeam: dto.showTeam ?? true },
      create: { clientId, projectId: dto.projectId, scope: dto.scope || '', showTeam: dto.showTeam ?? true },
    });

    const code = `SR-CLI-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const invite = await this.prisma.clientInvite.create({
      data: {
        clientId,
        projectId: dto.projectId,
        code,
        maxUses: 3,
        expiresAt: new Date(Date.now() + 30 * 86400000),
      },
    });

    await this.notifications.sendOrLogEmail({
      eventType: 'CLIENT_PROJECT_INVITE',
      recipient: client.email,
      cc: this.notifications.getCompanyEmail(),
      subject: `Client Portal Access: ${project.title} (${project.projectCode})`,
      body: `Hello ${client.contactName},\n\nYour project "${project.title}" is now available in the Standalone Robotics Client Portal (/client).\nSign in with ${client.email} and use invitation code: ${code}`,
    });

    this.excel.scheduleSync('client_project_assigned');
    return { clientProject: cp, invite };
  }

  @Post('join-project')
  async joinByCode(@Body() body: { code: string }, @CurrentUser() user: AuthUser) {
    const code = (body.code || '').trim().toUpperCase();
    const invite = await this.prisma.clientInvite.findUnique({
      where: { code },
      include: { client: true },
    });
    if (!invite || !invite.isActive) throw new BadRequestException('Invalid or inactive invitation code.');
    if (invite.expiresAt && invite.expiresAt < new Date()) throw new BadRequestException('Invitation code expired.');
    if (invite.usedCount >= invite.maxUses) throw new BadRequestException('Invitation code usage limit reached.');

    if (invite.client.userId && invite.client.userId !== user.id && !isExecutive(user)) {
      throw new ForbiddenException('This invitation belongs to a different client account.');
    }
    if (!invite.client.userId) {
      await this.prisma.client.update({ where: { id: invite.clientId }, data: { userId: user.id } });
    }
    await this.prisma.clientInvite.update({ where: { id: invite.id }, data: { usedCount: { increment: 1 } } });
    this.excel.scheduleSync('client_joined_project');
    return { ok: true, projectId: invite.projectId };
  }

  @Post('updates')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.PROJECT_MANAGER, ROLES.PROJECT_LEADER)
  async createUpdate(@Body() dto: CreateUpdateDto, @CurrentUser() actor: AuthUser) {
    const cp = await this.prisma.clientProject.findUnique({ where: { id: dto.clientProjectId } });
    if (!cp) throw new NotFoundException('Client project link not found.');

    const update = await this.prisma.projectUpdate.create({
      data: {
        clientProjectId: cp.id,
        projectId: cp.projectId,
        title: dto.title.trim(),
        summary: dto.summary.trim(),
        milestoneName: dto.milestoneName || '',
        status: isExecutive(actor) ? 'APPROVED' : 'PENDING_APPROVAL',
        authorId: actor.id,
        approvedById: isExecutive(actor) ? actor.id : null,
        approvedAt: isExecutive(actor) ? new Date() : null,
      },
    });
    this.excel.scheduleSync('client_update_created');
    return update;
  }

  @Patch('updates/:id/approve')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO)
  async approveUpdate(
    @Param('id') id: string,
    @Body() body: { status?: 'APPROVED' | 'REJECTED' },
    @CurrentUser() actor: AuthUser,
  ) {
    const status = body.status || 'APPROVED';
    const updated = await this.prisma.projectUpdate.update({
      where: { id },
      data: { status, approvedById: actor.id, approvedAt: new Date() },
      include: { clientProject: { include: { client: true } } },
    });

    if (status === 'APPROVED') {
      await this.notifications.sendOrLogEmail({
        eventType: 'CLIENT_MILESTONE_UPDATE',
        recipient: updated.clientProject.client.email,
        cc: this.notifications.getCompanyEmail(),
        subject: `Project Milestone Update: ${updated.title}`,
        body: `Hello ${updated.clientProject.client.contactName},\n\n${updated.summary}\n\nView full details in your Client Portal (/client).`,
      });
    }
    this.excel.scheduleSync('client_update_approved');
    return updated;
  }

  // Strictly filtered client portal view — NEVER exposes internal tasks, worktime, or HR records
  @Get('portal')
  async clientPortal(@CurrentUser() user: AuthUser) {
    const client = await this.prisma.client.findUnique({
      where: { userId: user.id },
      include: {
        projects: {
          include: {
            updates: {
              where: { status: 'APPROVED' },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
      },
    });

    if (!client) {
      if (isExecutive(user)) {
        return { client: null, projects: [] };
      }
      return { client: null, projects: [] };
    }

    const enrichedProjects = await Promise.all(
      client.projects.map(async (cp) => {
        const project = await this.prisma.project.findUnique({
          where: { id: cp.projectId },
          select: {
            id: true,
            projectCode: true,
            title: true,
            category: true,
            description: true,
            status: true,
            progressPercent: true,
            startDate: true,
            targetDate: true,
            manager: { select: { fullName: true } },
            stages: {
              select: { stageOrder: true, name: true, status: true, targetDate: true },
              orderBy: { stageOrder: 'asc' },
            },
            members: cp.showTeam
              ? {
                  select: {
                    projectRole: true,
                    user: {
                      select: {
                        fullName: true,
                        employeeProfile: { select: { designation: true } },
                      },
                    },
                  },
                }
              : false,
            documents: {
              where: { accessScope: 'CLIENT_VISIBLE' },
              select: { id: true, docCode: true, originalName: true, createdAt: true },
            },
          },
        });
        const feedbacks = await this.prisma.clientFeedback.findMany({
          where: { projectId: cp.projectId, authorId: user.id },
          orderBy: { createdAt: 'desc' },
        });
        return {
          clientProjectId: cp.id,
          scope: cp.scope,
          project,
          approvedUpdates: cp.updates,
          feedbacks,
        };
      }),
    );

    return { client, projects: enrichedProjects };
  }

  @Post('feedback')
  async submitFeedback(@Body() dto: FeedbackDto, @CurrentUser() user: AuthUser) {
    const fb = await this.prisma.clientFeedback.create({
      data: {
        projectId: dto.projectId,
        projectUpdateId: dto.projectUpdateId || null,
        authorId: user.id,
        message: dto.message.trim(),
        rating: dto.rating || null,
      },
    });
    this.excel.scheduleSync('client_feedback');
    return fb;
  }
}
