import { Body, Controller, Get, Logger, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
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
  private readonly logger = new Logger(EnquiriesController.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private excel: ExcelSyncService,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  private async syncToGoogleSheet(enquiry: any): Promise<void> {
    const sheetId =
      this.config.get<string>('GOOGLE_ENQUIRY_SHEET_ID') ||
      '1Q9umfZNLTYALgFm6gWGbvNySLHfmLV0C008Tu6YhqEo';
    const saJson = this.config.get<string>('GOOGLE_SERVICE_ACCOUNT_JSON');
    const webhookUrl =
      this.config.get<string>('ENQUIRY_SHEET_WEBHOOK_URL') ||
      'https://script.google.com/macros/s/AKfycbxpsQSHKORorzjatikq7HmefaLCiWe_bUpYT13ZDGOAWqTlUI9GTc3ss6ss5bjuGNpx/exec';

    if (saJson && sheetId) {
      try {
        const creds = saJson.trim().startsWith('{')
          ? JSON.parse(saJson)
          : JSON.parse(fs.readFileSync(path.resolve(process.cwd(), saJson), 'utf8'));
        const now = Math.floor(Date.now() / 1000);
        const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
        const claim = Buffer.from(
          JSON.stringify({
            iss: creds.client_email,
            scope: 'https://www.googleapis.com/auth/spreadsheets',
            aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
            exp: now + 3600,
            iat: now,
          }),
        ).toString('base64url');
        const sign = crypto.createSign('RSA-SHA256');
        sign.update(`${header}.${claim}`);
        const assertion = `${header}.${claim}.${sign.sign(creds.private_key, 'base64url')}`;
        const tokRes = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion,
          }),
        });
        if (!tokRes.ok) throw new Error(`OAuth ${tokRes.status}`);
        const tokData: any = await tokRes.json();

        const appendRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/A1:append?valueInputOption=USER_ENTERED`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${tokData.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              values: [
                [
                  enquiry.enquiryCode,
                  enquiry.createdAt.toISOString(),
                  enquiry.name,
                  enquiry.email,
                  enquiry.phone,
                  enquiry.company,
                  enquiry.interest,
                  enquiry.timeline,
                  enquiry.details,
                  enquiry.status,
                ],
              ],
            }),
          },
        );
        if (!appendRes.ok) {
          throw new Error(`Sheets API ${appendRes.status}: ${await appendRes.text()}`);
        }
        this.logger.log(`Appended ${enquiry.enquiryCode} to Google Sheet ${sheetId}`);
        return;
      } catch (err: any) {
        this.logger.warn(`Google Sheets API sync failed: ${err.message}`);
      }
    }

    if (webhookUrl) {
      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            enquiryId: enquiry.enquiryCode,
            enquiryType: enquiry.interest,
            projectName: enquiry.timeline || enquiry.interest,
            name: enquiry.name,
            email: enquiry.email,
            phone: enquiry.phone,
            company: enquiry.company,
            interest: enquiry.interest,
            timeline: enquiry.timeline,
            details: enquiry.details,
            status: enquiry.status,
          }),
        });
        this.logger.log(`Forwarded ${enquiry.enquiryCode} to enquiry webhook (${res.status})`);
      } catch (err: any) {
        this.logger.warn(`Enquiry webhook sync failed: ${err.message}`);
      }
    }
  }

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
    this.syncToGoogleSheet(enquiry).catch(() => {});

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
