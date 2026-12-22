import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import * as bcrypt from 'bcryptjs';
import { IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../drive/drive.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { validateUploadedFile } from '../common/file-validation';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, ROLES } from '../common/constants';

class UpdateApplicationDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() interviewAt?: string;
  @IsOptional() @IsString() hrNotes?: string;
}

@Controller('applications')
export class RecruitmentController {
  constructor(
    private prisma: PrismaService,
    private drive: DriveService,
    private excel: ExcelSyncService,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  @Public()
  @Post()
  @UseInterceptors(
    FileInterceptor('resume', {
      storage: memoryStorage(),
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
  async apply(
    @Body()
    body: {
      fullName?: string;
      name?: string;
      email: string;
      phone: string;
      college?: string;
      department?: string;
      academicYear?: string;
      position?: string;
      pos?: string;
      skills?: string;
      experience?: string;
      portfolioUrl?: string;
      link?: string;
      availability?: string;
      avail?: string;
      additionalInfo?: string;
    },
    @UploadedFile() resume?: Express.Multer.File,
  ) {
    const fullName = (body.fullName || body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const phone = (body.phone || '').trim();
    const position = (body.position || body.pos || 'Internship').trim();
    if (!fullName || !email || !phone) {
      throw new BadRequestException('Full name, email, and phone are required.');
    }

    const count = await this.prisma.application.count();
    const applicationCode = `SR-APP-${String(count + 1).padStart(4, '0')}`;

    let resumeDocId: string | null = null;
    if (resume) {
      validateUploadedFile(resume);
      const saved = this.drive.saveBuffer(
        'Internships/Applications',
        resume.originalname,
        resume.buffer,
        applicationCode,
      );
      const docCount = await this.prisma.document.count();
      const doc = await this.prisma.document.create({
        data: {
          docCode: `SR-DOC-${String(docCount + 1).padStart(4, '0')}`,
          originalName: resume.originalname,
          storedName: saved.storedName,
          storagePath: saved.storagePath,
          category: 'INTERNSHIP',
          mimeType: resume.mimetype || 'application/pdf',
          sizeBytes: saved.sizeBytes,
          accessScope: 'ADMIN_ONLY',
          description: `Resume for ${applicationCode} (${fullName})`,
        },
      });
      resumeDocId = doc.id;
    }

    const app = await this.prisma.application.create({
      data: {
        applicationCode,
        fullName,
        email,
        phone,
        college: body.college?.trim() || '',
        department: body.department?.trim() || '',
        academicYear: body.academicYear?.trim() || '',
        position,
        skills: body.skills?.trim() || '',
        experience: body.experience?.trim() || '',
        portfolioUrl: (body.portfolioUrl || body.link || '').trim(),
        availability: (body.availability || body.avail || '').trim(),
        additionalInfo: body.additionalInfo?.trim() || '',
        resumeDocId,
        status: 'SUBMITTED',
      },
    });

    await this.notifications.sendOrLogEmail({
      eventType: 'APPLICATION_RECEIVED',
      recipient: this.notifications.getCompanyEmail(),
      cc: email,
      subject: `[Application ${applicationCode}] ${position} — ${fullName}`,
      body: `Application ${applicationCode} received.\nApplicant: ${fullName} (${email}, ${phone})\nPosition: ${position}\nCollege: ${app.college}\nSkills: ${app.skills}`,
    });

    this.excel.scheduleSync('application_submitted');
    return {
      ok: true,
      applicationCode,
      status: app.status,
      message: `Application ${applicationCode} received! Track your status anytime with your email and reference ID.`,
    };
  }

  @Public()
  @Get('status')
  async trackStatus(
    @Query('code') code?: string,
    @Query('email') email?: string,
  ) {
    if (!code || !email) {
      throw new BadRequestException('Both application reference code and email are required.');
    }
    const app = await this.prisma.application.findFirst({
      where: {
        applicationCode: code.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
      },
      select: {
        applicationCode: true,
        fullName: true,
        position: true,
        status: true,
        interviewAt: true,
        hrNotes: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!app) throw new NotFoundException('No matching application found.');
    return app;
  }

  @Get()
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  listAll() {
    return this.prisma.application.findMany({ orderBy: { createdAt: 'desc' } });
  }

  @Patch(':id')
  @Roles(ROLES.CEO, ROLES.HR)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateApplicationDto,
    @CurrentUser() user: AuthUser,
  ) {
    const existing = await this.prisma.application.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Application not found.');

    const updated = await this.prisma.application.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.interviewAt ? { interviewAt: new Date(dto.interviewAt) } : {}),
        ...(dto.hrNotes !== undefined ? { hrNotes: dto.hrNotes } : {}),
      },
    });

    await this.notifications.sendOrLogEmail({
      eventType: 'APPLICATION_STATUS_CHANGE',
      recipient: updated.email,
      cc: this.notifications.getCompanyEmail(),
      subject: `Application ${updated.applicationCode} Update: ${updated.status}`,
      body: `Hello ${updated.fullName},\n\nYour application (${updated.applicationCode}) for ${updated.position} is now: ${updated.status}.\n${updated.interviewAt ? `Interview Scheduled: ${updated.interviewAt.toISOString().replace('T', ' ').slice(0, 16)} UTC\n` : ''}${updated.hrNotes ? `Notes: ${updated.hrNotes}` : ''}`,
    });

    await this.audit.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'APPLICATION_UPDATED',
      targetType: 'APPLICATION',
      targetId: updated.applicationCode,
      metadata: dto,
    });
    this.excel.scheduleSync('application_updated');
    return updated;
  }

  @Post(':id/onboard-intern')
  @Roles(ROLES.CEO, ROLES.HR)
  async onboardAsIntern(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    const app = await this.prisma.application.findUnique({ where: { id } });
    if (!app) throw new NotFoundException('Application not found.');

    const internRole = await this.prisma.role.findUnique({ where: { name: ROLES.INTERN } });
    if (!internRole) throw new NotFoundException('INTERN role missing.');

    const existingUser = await this.prisma.user.findUnique({ where: { email: app.email } });
    if (existingUser) {
      await this.prisma.application.update({ where: { id }, data: { status: 'JOINED' } });
      return { ok: true, userId: existingUser.id, email: existingUser.email, alreadyExisted: true };
    }

    const tempPass = 'ChangeMe@2026';
    const user = await this.prisma.user.create({
      data: {
        email: app.email,
        fullName: app.fullName,
        passwordHash: await bcrypt.hash(tempPass, 10),
        accountType: 'INTERN',
        accountStatus: 'ACTIVE',
        emailVerified: true,
        userRoles: { create: { roleId: internRole.id } },
      },
    });

    await this.prisma.application.update({ where: { id }, data: { status: 'JOINED' } });
    await this.notifications.notifyUser({
      userId: user.id,
      eventType: 'INTERN_ONBOARDED',
      title: 'Intern Account Activated',
      message: `Your Standalone Robotics Intern account is active. Sign in at /login with ${user.email} and enter your team joining code.`,
      linkPath: '/intern',
      emailTo: user.email,
      emailCc: this.notifications.getCompanyEmail(),
    });
    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INTERN_ONBOARDED',
      targetType: 'APPLICATION',
      targetId: app.applicationCode,
    });
    this.excel.scheduleSync('intern_onboarded');
    return { ok: true, userId: user.id, email: user.email, tempPassword: tempPass };
  }
}
