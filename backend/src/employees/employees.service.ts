import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../drive/drive.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/constants';

@Injectable()
export class EmployeesService {
  constructor(
    private prisma: PrismaService,
    private drive: DriveService,
    private excel: ExcelSyncService,
    private audit: AuditService,
    private notifications: NotificationsService,
  ) {}

  async listEmployees() {
    const profiles = await this.prisma.employeeProfile.findMany({
      include: {
        user: {
          include: {
            userRoles: { include: { role: true } },
            projectMembers: { select: { projectId: true } },
            taskAssignments: {
              include: { task: { select: { status: true } } },
            },
          },
        },
        department: true,
        reportingManager: { include: { user: true } },
      },
      orderBy: { employeeCode: 'asc' },
    });

    return profiles.map((p) => ({
      id: p.id,
      userId: p.userId,
      employeeCode: p.employeeCode,
      fullName: p.user.fullName,
      email: p.user.email,
      accountStatus: p.user.accountStatus,
      accountType: p.user.accountType,
      roles: p.user.userRoles.map((ur) => ur.role.name),
      designation: p.designation,
      departmentId: p.departmentId,
      department: p.department?.name || '',
      phone: p.phone,
      reportingManagerId: p.reportingManagerId,
      reportingManager: p.reportingManager?.user.fullName || '',
      status: p.status,
      joinDate: p.joinDate,
      projectCount: p.user.projectMembers.length,
      activeTaskCount: p.user.taskAssignments.filter(
        (ta) => !['COMPLETED', 'APPROVED', 'CANCELLED'].includes(ta.task.status),
      ).length,
      completedTaskCount: p.user.taskAssignments.filter((ta) =>
        ['COMPLETED', 'APPROVED'].includes(ta.task.status),
      ).length,
    }));
  }

  async listDepartments() {
    return this.prisma.department.findMany({
      include: { _count: { select: { employees: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async createEmployee(
    dto: {
      fullName: string;
      email: string;
      designation: string;
      departmentId?: string;
      phone?: string;
      roleName?: string;
      tempPassword?: string;
      reportingManagerId?: string;
    },
    actor: AuthUser,
  ) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new BadRequestException('An account with this email already exists.');
    }

    const roleName = dto.roleName || 'EMPLOYEE';
    const role = await this.prisma.role.findUnique({ where: { name: roleName } });
    if (!role) {
      throw new BadRequestException(`Unknown role: ${roleName}`);
    }

    const count = await this.prisma.employeeProfile.count();
    const employeeCode = `SR-EMP-${String(count + 1).padStart(3, '0')}`;
    const rawPass = dto.tempPassword || 'ChangeMe@2026';
    const passwordHash = await bcrypt.hash(rawPass, 10);

    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash,
        accountType: ['CEO', 'CTO', 'COO'].includes(roleName) ? 'DIRECTOR' : 'EMPLOYEE',
        accountStatus: 'ACTIVE',
        emailVerified: true,
        userRoles: { create: { roleId: role.id } },
        employeeProfile: {
          create: {
            employeeCode,
            designation: dto.designation.trim(),
            departmentId: dto.departmentId || null,
            phone: dto.phone || '',
            reportingManagerId: dto.reportingManagerId || null,
          },
        },
      },
      include: { employeeProfile: true, userRoles: { include: { role: true } } },
    });

    this.drive.ensureEmployeeFolder(employeeCode);

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'EMPLOYEE_CREATED',
      targetType: 'EMPLOYEE',
      targetId: employeeCode,
      metadata: { email, roleName, designation: dto.designation },
    });
    await this.audit.logActivity({
      actorId: actor.id,
      entityType: 'EMPLOYEE',
      entityId: user.id,
      action: 'EMPLOYEE_CREATED',
      description: `Created employee account ${employeeCode} (${dto.fullName}) as ${dto.designation}`,
    });

    await this.notifications.notifyUser({
      userId: user.id,
      eventType: 'ACCOUNT_CREATED',
      title: 'Welcome to Standalone Robotics Platform',
      message: `Your account (${employeeCode}) has been created for ${dto.designation}. Please sign in at /login and update your password.`,
      linkPath: '/employee',
      emailTo: email,
      emailCc: this.notifications.getCompanyEmail(),
    });

    this.excel.scheduleSync('employee_created');

    return {
      userId: user.id,
      employeeCode,
      email: user.email,
      fullName: user.fullName,
      designation: user.employeeProfile?.designation,
      roles: user.userRoles.map((r) => r.role.name),
    };
  }

  async updateEmployee(
    profileId: string,
    dto: {
      fullName?: string;
      designation?: string;
      departmentId?: string | null;
      phone?: string;
      status?: string;
      accountStatus?: string;
      roleName?: string;
    },
    actor: AuthUser,
  ) {
    const profile = await this.prisma.employeeProfile.findUnique({
      where: { id: profileId },
      include: { user: true },
    });
    if (!profile) throw new NotFoundException('Employee not found.');

    if (dto.fullName || dto.accountStatus) {
      await this.prisma.user.update({
        where: { id: profile.userId },
        data: {
          ...(dto.fullName ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.accountStatus ? { accountStatus: dto.accountStatus } : {}),
        },
      });
    }

    if (dto.roleName) {
      const role = await this.prisma.role.findUnique({ where: { name: dto.roleName } });
      if (!role) throw new BadRequestException(`Unknown role: ${dto.roleName}`);
      await this.prisma.userRole.deleteMany({ where: { userId: profile.userId } });
      await this.prisma.userRole.create({
        data: { userId: profile.userId, roleId: role.id },
      });
    }

    const updated = await this.prisma.employeeProfile.update({
      where: { id: profileId },
      data: {
        ...(dto.designation ? { designation: dto.designation.trim() } : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
      include: { user: { include: { userRoles: { include: { role: true } } } }, department: true },
    });

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'EMPLOYEE_UPDATED',
      targetType: 'EMPLOYEE',
      targetId: updated.employeeCode,
      metadata: dto,
    });
    this.excel.scheduleSync('employee_updated');
    return updated;
  }
}
