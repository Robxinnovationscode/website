import { Controller, Get, Header } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, COMPLETED_TASK_STATUSES, isExecutive, ROLES } from '../common/constants';

@Controller('analytics')
export class AnalyticsController {
  constructor(
    private prisma: PrismaService,
    private excel: ExcelSyncService,
  ) {}

  @Get('overview')
  async overview(@CurrentUser() user: AuthUser) {
    const exec = isExecutive(user);
    const now = new Date();

    if (exec) {
      const [
        totalEmployees,
        activeEmployees,
        projects,
        tasks,
        newEnquiries,
        documentsCount,
        pendingReviewCount,
        recentActivities,
        auditLogs,
        totalInterns,
        activeBatches,
        pendingApplications,
        totalClients,
        todayWorkSessions,
      ] = await Promise.all([
        this.prisma.employeeProfile.count(),
        this.prisma.employeeProfile.count({ where: { status: 'ACTIVE' } }),
        this.prisma.project.findMany({
          include: { leader: { select: { fullName: true } }, _count: { select: { tasks: true, members: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.task.findMany({ select: { status: true, deadline: true } }),
        this.prisma.enquiry.count({ where: { status: 'NEW' } }),
        this.prisma.document.count(),
        this.prisma.task.count({ where: { status: 'SUBMITTED_FOR_REVIEW' } }),
        this.prisma.activityLog.findMany({
          include: {
            actor: { select: { fullName: true } },
            project: { select: { projectCode: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        this.prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        this.prisma.user.count({ where: { accountType: 'INTERN' } }),
        this.prisma.internshipBatch.count({ where: { status: 'ACTIVE' } }),
        this.prisma.application.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
        this.prisma.client.count({ where: { status: 'ACTIVE' } }),
        this.prisma.workSession.count({
          where: { startedAt: { gte: new Date(new Date().toISOString().slice(0, 10)) } },
        }),
      ]);

      return {
        scope: 'EXECUTIVE',
        stats: {
          totalEmployees,
          activeEmployees,
          totalInterns,
          activeBatches,
          pendingApplications,
          totalClients,
          todayWorkSessions,
          totalProjects: projects.length,
          activeProjects: projects.filter((p) => p.status === 'IN_PROGRESS').length,
          completedProjects: projects.filter((p) => p.status === 'COMPLETED').length,
          totalTasks: tasks.length,
          pendingTasks: tasks.filter(
            (t) => !COMPLETED_TASK_STATUSES.includes(t.status) && t.status !== 'CANCELLED',
          ).length,
          completedTasks: tasks.filter((t) => COMPLETED_TASK_STATUSES.includes(t.status)).length,
          pendingReviewCount,
          overdueTasks: tasks.filter(
            (t) =>
              t.deadline &&
              t.deadline < now &&
              !COMPLETED_TASK_STATUSES.includes(t.status) &&
              t.status !== 'CANCELLED',
          ).length,
          newEnquiries,
          documentsCount,
        },
        excelLastSyncedAt: this.excel.getLastSyncedAt(),
        projects: projects.slice(0, 8),
        recentActivities,
        auditLogs,
      };
    }

    // Employee scoped overview
    const [myProjects, myTasks, assignedByMe, unreadNotifications] = await Promise.all([
      this.prisma.project.findMany({
        where: { members: { some: { userId: user.id } } },
        include: {
          leader: { select: { fullName: true } },
          members: { where: { userId: user.id }, select: { projectRole: true, canDelegate: true, canReview: true } },
          _count: { select: { tasks: true, members: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.task.findMany({
        where: { assignees: { some: { userId: user.id } } },
        include: { project: { select: { projectCode: true, title: true } } },
        orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
      }),
      this.prisma.task.count({ where: { assignedById: user.id } }),
      this.prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    ]);

    return {
      scope: 'EMPLOYEE',
      stats: {
        myProjects: myProjects.length,
        assignedTasks: myTasks.length,
        pendingTasks: myTasks.filter(
          (t) => !COMPLETED_TASK_STATUSES.includes(t.status) && t.status !== 'CANCELLED',
        ).length,
        awaitingReview: myTasks.filter((t) => t.status === 'SUBMITTED_FOR_REVIEW').length,
        completedTasks: myTasks.filter((t) => COMPLETED_TASK_STATUSES.includes(t.status)).length,
        overdueTasks: myTasks.filter(
          (t) =>
            t.deadline &&
            t.deadline < now &&
            !COMPLETED_TASK_STATUSES.includes(t.status) &&
            t.status !== 'CANCELLED',
        ).length,
        delegatedByMe: assignedByMe,
        unreadNotifications,
      },
      projects: myProjects,
      tasks: myTasks.slice(0, 10),
    };
  }

  @Get('detailed')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  async detailed() {
    const [departments, projects, applications, enquiries, workSessions, batches] =
      await Promise.all([
        this.prisma.department.findMany({ include: { _count: { select: { employees: true } } } }),
        this.prisma.project.findMany({
          include: {
            tasks: { select: { status: true } },
            members: { select: { id: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.application.groupBy({ by: ['status'], _count: true }),
        this.prisma.enquiry.groupBy({ by: ['status'], _count: true }),
        this.prisma.workSession.findMany({
          where: { status: 'COMPLETED' },
          select: { totalSeconds: true, user: { select: { fullName: true } } },
        }),
        this.prisma.internshipBatch.findMany({
          include: { teams: { include: { _count: { select: { members: true } } } } },
        }),
      ]);

    const hoursByUser = new Map<string, number>();
    for (const ws of workSessions) {
      hoursByUser.set(
        ws.user.fullName,
        (hoursByUser.get(ws.user.fullName) || 0) + ws.totalSeconds / 3600,
      );
    }

    return {
      departments: departments.map((d) => ({
        code: d.code,
        name: d.name,
        employees: d._count.employees,
      })),
      projects: projects.map((p) => ({
        projectCode: p.projectCode,
        title: p.title,
        status: p.status,
        progressPercent: p.progressPercent,
        totalTasks: p.tasks.length,
        completedTasks: p.tasks.filter((t) => COMPLETED_TASK_STATUSES.includes(t.status)).length,
        members: p.members.length,
      })),
      recruitmentFunnel: applications.map((a) => ({ status: a.status, count: a._count })),
      enquiryFunnel: enquiries.map((e) => ({ status: e.status, count: e._count })),
      worktimeByEmployee: [...hoursByUser.entries()].map(([name, hours]) => ({
        name,
        hours: Math.round(hours * 100) / 100,
      })),
      internshipBatches: batches.map((b) => ({
        batchCode: b.batchCode,
        title: b.title,
        teams: b.teams.length,
        interns: b.teams.reduce((sum, t) => sum + t._count.members, 0),
      })),
    };
  }

  @Get('export.csv')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="StandaloneRobotics_Projects_Report.csv"')
  async exportCsv() {
    const projects = await this.prisma.project.findMany({
      include: { leader: { select: { fullName: true } }, tasks: { select: { status: true } } },
      orderBy: { projectCode: 'asc' },
    });
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Project Code', 'Title', 'Category', 'Status', 'Priority', 'Progress (%)', 'Leader', 'Total Tasks', 'Completed Tasks'].join(','),
      ...projects.map((p) =>
        [
          esc(p.projectCode),
          esc(p.title),
          esc(p.category),
          esc(p.status),
          esc(p.priority),
          p.progressPercent.toFixed(1),
          esc(p.leader?.fullName || 'Unassigned'),
          p.tasks.length,
          p.tasks.filter((t) => COMPLETED_TASK_STATUSES.includes(t.status)).length,
        ].join(','),
      ),
    ];
    return rows.join('\n');
  }
}
