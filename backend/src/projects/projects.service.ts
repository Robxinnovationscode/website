import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../drive/drive.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AuthUser,
  COMPLETED_TASK_STATUSES,
  ENGINEERING_LIFECYCLE_STAGES,
  isExecutive,
} from '../common/constants';

@Injectable()
export class ProjectsService {
  constructor(
    private prisma: PrismaService,
    private drive: DriveService,
    private excel: ExcelSyncService,
    private audit: AuditService,
    private notifications: NotificationsService,
  ) {}

  async assertProjectAccess(projectId: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { members: true },
    });
    if (!project) throw new NotFoundException('Project not found.');
    if (isExecutive(user)) return { project, member: null };

    const member = project.members.find((m) => m.userId === user.id);
    if (!member) {
      throw new ForbiddenException(
        'You do not have permission to access this project.',
      );
    }
    return { project, member };
  }

  async recalculateProgress(projectId: string): Promise<number> {
    const tasks = await this.prisma.task.findMany({
      where: { projectId, status: { not: 'CANCELLED' } },
      select: { weight: true, status: true },
    });
    const totalWeight = tasks.reduce((sum, t) => sum + (t.weight || 1), 0);
    const completedWeight = tasks
      .filter((t) => COMPLETED_TASK_STATUSES.includes(t.status))
      .reduce((sum, t) => sum + (t.weight || 1), 0);

    const progressPercent =
      totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 1000) / 10 : 0;

    await this.prisma.project.update({
      where: { id: projectId },
      data: { progressPercent },
    });
    return progressPercent;
  }

  async listProjects(user: AuthUser) {
    const where = isExecutive(user)
      ? {}
      : { members: { some: { userId: user.id } } };

    return this.prisma.project.findMany({
      where,
      include: {
        manager: { select: { id: true, fullName: true, email: true } },
        leader: { select: { id: true, fullName: true, email: true } },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                employeeProfile: { select: { employeeCode: true, designation: true } },
              },
            },
          },
        },
        _count: { select: { tasks: true, documents: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getProject(projectId: string, user: AuthUser) {
    await this.assertProjectAccess(projectId, user);
    return this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        manager: { select: { id: true, fullName: true, email: true } },
        leader: { select: { id: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                employeeProfile: {
                  select: { employeeCode: true, designation: true, department: { select: { name: true } } },
                },
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
        stages: {
          include: {
            owner: { select: { id: true, fullName: true } },
            _count: { select: { tasks: true } },
          },
          orderBy: { stageOrder: 'asc' },
        },
        tasks: {
          include: {
            stage: { select: { id: true, name: true, stageOrder: true } },
            assignedBy: { select: { id: true, fullName: true } },
            reviewer: { select: { id: true, fullName: true } },
            assignees: {
              include: { user: { select: { id: true, fullName: true, email: true } } },
            },
            submissions: { orderBy: { versionNumber: 'desc' }, take: 1 },
            _count: { select: { comments: true, submissions: true, subtasks: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        documents: {
          include: { uploadedBy: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
        activityLogs: {
          include: { actor: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 40,
        },
      },
    });
  }

  async createProject(
    dto: {
      title: string;
      category?: string;
      description?: string;
      objectives?: string;
      priority?: string;
      status?: string;
      visibility?: string;
      clientName?: string;
      startDate?: string;
      targetDate?: string;
      managerId?: string;
      leaderId?: string;
      memberIds?: string[];
    },
    actor: AuthUser,
  ) {
    const year = new Date().getFullYear();
    const count = await this.prisma.project.count();
    const projectCode = `SR-PRJ-${year}-${String(count + 1).padStart(3, '0')}`;

    // Collect unique members to enroll automatically
    const memberMap = new Map<string, { projectRole: string; canDelegate: boolean; canReview: boolean }>();
    if (dto.managerId) {
      memberMap.set(dto.managerId, {
        projectRole: 'PROJECT_MANAGER',
        canDelegate: true,
        canReview: true,
      });
    }
    if (dto.leaderId) {
      memberMap.set(dto.leaderId, {
        projectRole: 'PROJECT_LEADER',
        canDelegate: true,
        canReview: true,
      });
    }
    for (const uid of dto.memberIds || []) {
      if (!memberMap.has(uid)) {
        memberMap.set(uid, { projectRole: 'MEMBER', canDelegate: false, canReview: false });
      }
    }

    const project = await this.prisma.project.create({
      data: {
        projectCode,
        title: dto.title.trim(),
        category: dto.category || 'Robotics & Automation',
        description: dto.description || '',
        objectives: dto.objectives || '',
        priority: dto.priority || 'MEDIUM',
        status: dto.status || 'IN_PROGRESS',
        visibility: dto.visibility || 'INTERNAL',
        clientName: dto.clientName || '',
        startDate: dto.startDate ? new Date(dto.startDate) : new Date(),
        targetDate: dto.targetDate ? new Date(dto.targetDate) : null,
        createdById: actor.id,
        managerId: dto.managerId || actor.id,
        leaderId: dto.leaderId || null,
        stages: {
          create: ENGINEERING_LIFECYCLE_STAGES.map((name, i) => ({
            stageOrder: i + 1,
            name,
            status: i === 0 ? 'IN_PROGRESS' : 'NOT_STARTED',
            ownerId: i === 0 ? dto.leaderId || actor.id : null,
          })),
        },
        members: {
          create: [...memberMap.entries()].map(([userId, meta]) => ({
            userId,
            projectRole: meta.projectRole,
            canDelegate: meta.canDelegate,
            canReview: meta.canReview,
          })),
        },
      },
      include: {
        stages: { orderBy: { stageOrder: 'asc' } },
        members: { include: { user: { select: { id: true, fullName: true, email: true } } } },
      },
    });

    this.drive.ensureProjectFolders(projectCode);

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'PROJECT_CREATED',
      targetType: 'PROJECT',
      targetId: projectCode,
      metadata: { title: project.title, memberCount: project.members.length },
    });
    await this.audit.logActivity({
      projectId: project.id,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: project.id,
      action: 'PROJECT_CREATED',
      description: `Created project ${projectCode}: ${project.title} with 8 engineering lifecycle phases`,
    });

    // Notify enrolled members
    for (const m of project.members) {
      if (m.userId === actor.id) continue;
      await this.notifications.notifyUser({
        userId: m.userId,
        eventType: 'PROJECT_CREATED',
        title: `Added to project ${projectCode}`,
        message: `${actor.fullName} added you to "${project.title}" as ${m.projectRole.replace('_', ' ')}.`,
        linkPath: `/projects/${project.id}`,
        emailTo: m.user.email,
      });
    }

    this.excel.scheduleSync('project_created');
    return project;
  }

  async updateProject(
    projectId: string,
    dto: {
      title?: string;
      description?: string;
      objectives?: string;
      status?: string;
      priority?: string;
      visibility?: string;
      clientName?: string;
      leaderId?: string | null;
      managerId?: string | null;
      targetDate?: string | null;
    },
    actor: AuthUser,
  ) {
    const existing = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!existing) throw new NotFoundException('Project not found.');

    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.objectives !== undefined ? { objectives: dto.objectives } : {}),
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.visibility ? { visibility: dto.visibility } : {}),
        ...(dto.clientName !== undefined ? { clientName: dto.clientName } : {}),
        ...(dto.leaderId !== undefined ? { leaderId: dto.leaderId } : {}),
        ...(dto.managerId !== undefined ? { managerId: dto.managerId } : {}),
        ...(dto.targetDate !== undefined
          ? { targetDate: dto.targetDate ? new Date(dto.targetDate) : null }
          : {}),
      },
    });

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'PROJECT_UPDATED',
      targetType: 'PROJECT',
      targetId: existing.projectCode,
      metadata: dto,
    });
    this.excel.scheduleSync('project_updated');
    return updated;
  }

  async addOrUpdateMember(
    projectId: string,
    dto: {
      userId: string;
      projectRole?: string;
      canDelegate?: boolean;
      canReview?: boolean;
    },
    actor: AuthUser,
  ) {
    const { project, member: actorMember } = await this.assertProjectAccess(projectId, actor);
    const canManageMembers =
      isExecutive(actor) ||
      actorMember?.projectRole === 'PROJECT_MANAGER' ||
      actorMember?.projectRole === 'PROJECT_LEADER';
    if (!canManageMembers) {
      throw new ForbiddenException('Only executives or project leaders can manage team members.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) throw new NotFoundException('User not found.');

    const projectRole = dto.projectRole || 'MEMBER';
    const isLead = projectRole === 'PROJECT_LEADER' || projectRole === 'PROJECT_MANAGER';

    const saved = await this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: dto.userId } },
      update: {
        projectRole,
        canDelegate: dto.canDelegate ?? isLead,
        canReview: dto.canReview ?? isLead,
      },
      create: {
        projectId,
        userId: dto.userId,
        projectRole,
        canDelegate: dto.canDelegate ?? isLead,
        canReview: dto.canReview ?? isLead,
      },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });

    await this.audit.logActivity({
      projectId,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: projectId,
      action: 'MEMBER_ASSIGNED',
      description: `Assigned ${user.fullName} to ${project.projectCode} as ${projectRole}`,
    });

    await this.notifications.notifyUser({
      userId: user.id,
      eventType: 'PROJECT_MEMBER_ADDED',
      title: `Assigned to ${project.projectCode}`,
      message: `${actor.fullName} assigned you to "${project.title}" as ${projectRole.replace('_', ' ')}.`,
      linkPath: `/projects/${projectId}`,
      emailTo: user.email,
    });

    this.excel.scheduleSync('member_assigned');
    return saved;
  }

  async removeMember(projectId: string, userId: string, actor: AuthUser) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found.');
    if (!isExecutive(actor)) {
      throw new ForbiddenException('Only executives can remove members from a project.');
    }
    await this.prisma.projectMember.deleteMany({ where: { projectId, userId } });
    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'PROJECT_MEMBER_REMOVED',
      targetType: 'PROJECT',
      targetId: project.projectCode,
      metadata: { userId },
    });
    this.excel.scheduleSync('member_removed');
    return { ok: true };
  }

  async updateStage(
    projectId: string,
    stageId: string,
    dto: { status?: string; ownerId?: string | null; targetDate?: string | null },
    actor: AuthUser,
  ) {
    const { member } = await this.assertProjectAccess(projectId, actor);
    if (
      !isExecutive(actor) &&
      member?.projectRole !== 'PROJECT_LEADER' &&
      member?.projectRole !== 'PROJECT_MANAGER'
    ) {
      throw new ForbiddenException('Only project leaders or executives can update stages.');
    }

    const updated = await this.prisma.projectStage.update({
      where: { id: stageId },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.ownerId !== undefined ? { ownerId: dto.ownerId } : {}),
        ...(dto.targetDate !== undefined
          ? { targetDate: dto.targetDate ? new Date(dto.targetDate) : null }
          : {}),
      },
    });
    await this.audit.logActivity({
      projectId,
      actorId: actor.id,
      entityType: 'PROJECT',
      entityId: stageId,
      action: 'STAGE_UPDATED',
      description: `Updated lifecycle stage "${updated.name}" to ${updated.status}`,
    });
    this.excel.scheduleSync('stage_updated');
    return updated;
  }
}
