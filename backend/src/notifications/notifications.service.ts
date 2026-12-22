import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Subject, Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly companyEmail: string;
  private readonly events$ = new Subject<{ userId: string; payload: any }>();
  private digestTimer: NodeJS.Timeout | null = null;
  private lastDigestDate = '';

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private excel: ExcelSyncService,
  ) {
    this.companyEmail =
      this.config.get<string>('COMPANY_EMAIL') || 'standalonerobotics@gmail.com';
    const host = this.config.get<string>('SMTP_HOST');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.config.get<string>('SMTP_PORT') || 587),
        secure: this.config.get<string>('SMTP_SECURE') === 'true',
        auth: { user, pass },
      });
    }
  }

  onModuleInit() {
    // Hourly check for daily management digest & failed email retry
    this.digestTimer = setInterval(() => {
      this.retryFailedEmails().catch(() => {});
      const targetHour = Number(this.config.get<string>('DAILY_DIGEST_HOUR') || 13);
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      if (now.getUTCHours() === targetHour && this.lastDigestDate !== today) {
        this.lastDigestDate = today;
        this.sendDailyDigest().catch(() => {});
      }
    }, 3600_000);
  }

  onModuleDestroy() {
    if (this.digestTimer) clearInterval(this.digestTimer);
  }

  streamForUser(userId: string): Observable<MessageEvent> {
    return this.events$.asObservable().pipe(
      filter((e) => e.userId === userId),
      map((e) => ({ data: e.payload }) as MessageEvent),
    );
  }

  getCompanyEmail(): string {
    return this.companyEmail;
  }

  async notifyUser(params: {
    userId: string;
    eventType: string;
    title: string;
    message: string;
    linkPath?: string;
    emailTo?: string;
    emailCc?: string;
    emailSubject?: string;
  }) {
    const created = await this.prisma.notification.create({
      data: {
        userId: params.userId,
        eventType: params.eventType,
        title: params.title,
        message: params.message,
        linkPath: params.linkPath || '',
      },
    });
    this.events$.next({ userId: params.userId, payload: created });

    if (params.emailTo) {
      await this.sendOrLogEmail({
        eventType: params.eventType,
        recipient: params.emailTo,
        cc: params.emailCc || '',
        subject: params.emailSubject || `[Standalone Robotics] ${params.title}`,
        body: params.message,
      });
    }
    this.excel.scheduleSync(`notify:${params.eventType}`);
  }

  async sendOrLogEmail(params: {
    eventType: string;
    recipient: string;
    cc?: string;
    subject: string;
    body: string;
  }) {
    let status = 'LOGGED';
    let errorMessage = '';

    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from: `"Standalone Robotics Platform" <${this.companyEmail}>`,
          to: params.recipient,
          cc: params.cc || undefined,
          subject: params.subject,
          text: params.body,
        });
        status = 'SENT';
      } catch (err: any) {
        status = 'FAILED';
        errorMessage = err?.message || 'SMTP send error';
        this.logger.warn(`Email send failed to ${params.recipient}: ${errorMessage}`);
      }
    } else {
      this.logger.log(
        `[EMAIL LOGGED - no SMTP configured] To: ${params.recipient}${params.cc ? ` | CC: ${params.cc}` : ''} | Subject: ${params.subject}`,
      );
    }

    const entry = await this.prisma.emailLog.create({
      data: {
        eventType: params.eventType,
        recipient: params.recipient,
        cc: params.cc || '',
        subject: params.subject,
        bodyPreview: params.body.slice(0, 500),
        status,
        errorMessage,
      },
    });
    this.excel.scheduleSync(`email:${params.eventType}`);
    return entry;
  }

  async listForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markRead(userId: string, notificationId: string) {
    return this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
  }

  async markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  async listEmailLogs() {
    return this.prisma.emailLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async retryFailedEmails() {
    if (!this.transporter) return { retried: 0 };
    const failed = await this.prisma.emailLog.findMany({
      where: { status: 'FAILED', retryCount: { lt: 3 } },
      take: 20,
    });
    let retried = 0;
    for (const log of failed) {
      try {
        await this.transporter.sendMail({
          from: `"Standalone Robotics Platform" <${this.companyEmail}>`,
          to: log.recipient,
          cc: log.cc || undefined,
          subject: log.subject,
          text: log.bodyPreview,
        });
        await this.prisma.emailLog.update({
          where: { id: log.id },
          data: { status: 'SENT', errorMessage: '', retryCount: { increment: 1 } },
        });
        retried += 1;
      } catch (err: any) {
        await this.prisma.emailLog.update({
          where: { id: log.id },
          data: {
            retryCount: { increment: 1 },
            errorMessage: err?.message || 'Retry failed',
          },
        });
      }
    }
    return { retried };
  }

  async sendDailyDigest() {
    const since = new Date(Date.now() - 86400_000);
    const [newEnquiries, newApps, newTasks, pendingReviews, overdueTasks] =
      await Promise.all([
        this.prisma.enquiry.count({ where: { createdAt: { gte: since } } }),
        this.prisma.application.count({ where: { createdAt: { gte: since } } }),
        this.prisma.task.count({ where: { createdAt: { gte: since } } }),
        this.prisma.task.count({ where: { status: 'SUBMITTED_FOR_REVIEW' } }),
        this.prisma.task.count({
          where: {
            deadline: { lt: new Date() },
            status: { notIn: ['COMPLETED', 'APPROVED', 'CANCELLED'] },
          },
        }),
      ]);

    const summary = [
      `Standalone Robotics — Daily Management Summary (${new Date().toISOString().slice(0, 10)})`,
      `• New Enquiries (24h): ${newEnquiries}`,
      `• New Applications (24h): ${newApps}`,
      `• Tasks Created (24h): ${newTasks}`,
      `• Pending Reviews: ${pendingReviews}`,
      `• Overdue Tasks: ${overdueTasks}`,
    ].join('\n');

    return this.sendOrLogEmail({
      eventType: 'DAILY_DIGEST',
      recipient: this.companyEmail,
      subject: `[Daily Digest] Standalone Robotics Operations (${new Date().toISOString().slice(0, 10)})`,
      body: summary,
    });
  }
}
