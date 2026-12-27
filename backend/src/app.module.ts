import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from './prisma/prisma.module';
import { DriveModule } from './drive/drive.module';
import { ExcelModule } from './excel/excel.module';
import { WordModule } from './word/word.module';
import { AuditModule } from './audit/audit.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuthModule } from './auth/auth.module';
import { EmployeesModule } from './employees/employees.module';
import { ProjectsModule } from './projects/projects.module';
import { TasksModule } from './tasks/tasks.module';
import { DocumentsModule } from './documents/documents.module';
import { EnquiriesModule } from './enquiries/enquiries.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { DailyReportsModule } from './daily-reports/daily-reports.module';
import { InternshipsModule } from './internships/internships.module';
import { RecruitmentModule } from './recruitment/recruitment.module';
import { ClientsModule } from './clients/clients.module';
import { WorktimeModule } from './worktime/worktime.module';
import { CmsModule } from './cms/cms.module';
import { WorkspaceModule } from './workspace/workspace.module';
import { CertificatesModule } from './certificates/certificates.module';
import { AuthGuard } from './common/guards/auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator';

@Controller('health')
class HealthController {
  @Public()
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'Standalone Robotics Digital Ecosystem API',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'sr-dev-secret-2026',
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN') || '12h' },
      }),
    }),
    PrismaModule,
    DriveModule,
    ExcelModule,
    WordModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    EmployeesModule,
    ProjectsModule,
    TasksModule,
    DocumentsModule,
    EnquiriesModule,
    AnalyticsModule,
    DailyReportsModule,
    InternshipsModule,
    RecruitmentModule,
    ClientsModule,
    WorktimeModule,
    CmsModule,
    WorkspaceModule,
    CertificatesModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
