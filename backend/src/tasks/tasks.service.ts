import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { DriveService } from '../drive/drive.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { validateUploadedFile } from '../common/file-validation';
import { AuthUser, isExecutive, sanitizeFolderName } from '../common/constants';

@Injectable()
export class TasksService {
  constructor(
    private prisma: PrismaService,
    private projects: ProjectsService,
    private drive: DriveService,
    private excel: ExcelSyncService,
    private audit: AuditService,
    private notifications: NotificationsService,
  ) {}

  async listTasks(user: AuthUser, filters: { projectId?: string; mine?: boolean; status?: string }) {
    const where: any = {};
    if (filters.projectId) {
      await this.projects.assertProjectAccess(filters.projectId, user);
      where.projectId = filters.projectId;
    } else if (!isExecutive(user)) {
      where.project = { members: { some: { userId: user.id } } };
    }
    if (filters.mine) {
      where.assignees = { some: { userId: user.id } };
    }
    if (filters.status) {
      where.status = filters.status;
    }

    return this.prisma.task.findMany({
      where,
      include: {
        project: { select: { id: true, projectCode: true, title: true } },
        stage: { select: { id: true, name: true, stageOrder: true } },
        parentTask: { select: { id: true, taskCode: true, title: true } },
        assignedBy: { select: { id: true, fullName: true } },
        reviewer: { select: { id: true, fullName: true } },
        assignees: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        submissions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: { id: true, versionNumber: true, status: true, createdAt: true },
        },
        _count: { select: { comments: true, submissions: true, subtasks: true } },
      },
      orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async getTask(taskId: string, user: AuthUser) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        project: {
          include: {
            members: {
              include: { user: { select: { id: true, fullName: true, email: true } } },
            },
          },
        },
        stage: true,
        parentTask: { select: { id: true, taskCode: true, title: true } },
        subtasks: {
          include: {
            assignees: { include: { user: { select: { id: true, fullName: true } } } },
          },
        },
        createdBy: { select: { id: true, fullName: true, email: true } },
        assignedBy: { select: { id: true, fullName: true, email: true } },
        reviewer: { select: { id: true, fullName: true, email: true } },
        assignees: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        comments: {
          include: { author: { select: { id: true, fullName: true, accountType: true } } },
          orderBy: { createdAt: 'asc' },
        },
        submissions: {
          include: {
            submittedBy: { select: { id: true, fullName: true, email: true } },
            reviewer: { select: { id: true, fullName: true, email: true } },
            files: { include: { document: true } },
          },
          orderBy: { versionNumber: 'desc' },
        },
      },
    });
    if (!task) throw new NotFoundException('Task not found.');
    await this.projects.assertProjectAccess(task.projectId, user);
    return task;
  }

  async createTask(
    dto: {
      projectId: string;
      stageId?: string;
      parentTaskId?: string;
      title: string;
      description?: string;
      priority?: string;
      weight?: number;
      startDate?: string;
      deadline?: string;
      reviewerId?: string;
      assigneeIds: string[];
    },
    actor: AuthUser,
  ) {
    const { project, member } = await this.projects.assertProjectAccess(
      dto.projectId,
      actor,
    );

    const canDelegate =
      isExecutive(actor) ||
      Boolean(member?.canDelegate) ||
      member?.projectRole === 'PROJECT_LEADER' ||
      member?.projectRole === 'PROJECT_MANAGER';

    if (!canDelegate) {
      throw new ForbiddenException(
        'You do not have delegation rights in this project. Ask the CEO or Project Leader to grant delegation permission.',
      );
    }

    if (!dto.assigneeIds || dto.assigneeIds.length === 0) {
      throw new BadRequestException('Select at least one assignee for the task.');
    }

    // Verify assignees belong to the project (unless executive auto-adds)
    const members = await this.prisma.projectMember.findMany({
      where: { projectId: dto.projectId },
    });
    const memberUserIds = new Set(members.map((m) => m.userId));
    for (const uid of dto.assigneeIds) {
      if (!memberUserIds.has(uid)) {
        if (isExecutive(actor)) {
          await this.prisma.projectMember.create({
            data: { projectId: dto.projectId, userId: uid, projectRole: 'MEMBER' },
          });
        } else {
          throw new BadRequestException(
            'Tasks can only be delegated to members of the same project.',
          );
        }
      }
    }

    const count = await this.prisma.task.count();
    const taskCode = `SR-TSK-${String(count + 1).padStart(4, '0')}`;

    const task = await this.prisma.task.create({
      data: {
        taskCode,
        projectId: dto.projectId,
        stageId: dto.stageId || null,
        parentTaskId: dto.parentTaskId || null,
        title: dto.title.trim(),
        description: dto.description || '',
        priority: dto.priority || 'MEDIUM',
        status: 'ASSIGNED',
        weight: dto.weight && dto.weight > 0 ? Number(dto.weight) : 1,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        deadline: dto.deadline ? new Date(dto.deadline) : null,
        createdById: actor.id,
        assignedById: actor.id,
        reviewerId: dto.reviewerId || actor.id,
        assignees: {
          create: [...new Set(dto.assigneeIds)].map((userId) => ({ userId })),
        },
      },
      include: {
        assignees: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        project: { select: { projectCode: true, title: true } },
      },
    });

    await this.projects.recalculateProgress(dto.projectId);

    await this.audit.logActivity({
      projectId: dto.projectId,
      actorId: actor.id,
      entityType: 'TASK',
      entityId: task.id,
      action: dto.parentTaskId ? 'SUBTASK_DELEGATED' : 'TASK_ASSIGNED',
      description: `${actor.fullName} assigned ${taskCode} "${task.title}" to ${task.assignees.map((a) => a.user.fullName).join(', ')}`,
    });

    for (const a of task.assignees) {
      await this.notifications.notifyUser({
        userId: a.userId,
        eventType: 'TASK_ASSIGNED',
        title: `New task ${taskCode}: ${task.title}`,
        message: [
          `Task: ${task.title} (${taskCode})`,
          `Project: ${project.title} (${project.projectCode})`,
          `Assigned By: ${actor.fullName}`,
          `Priority: ${task.priority}`,
          task.deadline ? `Deadline: ${task.deadline.toISOString().slice(0, 10)}` : 'Deadline: Not specified',
          task.description ? `\nRequirements:\n${task.description}` : '',
        ].join('\n'),
        linkPath: `/tasks/${task.id}`,
        emailTo: a.user.email,
        emailCc: actor.email,
      });
    }

    this.excel.scheduleSync('task_created');
    return task;
  }

  async updateTask(
    taskId: string,
    dto: {
      status?: string;
      priority?: string;
      title?: string;
      description?: string;
      deadline?: string | null;
      weight?: number;
    },
    actor: AuthUser,
  ) {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Task not found.');
    const { member } = await this.projects.assertProjectAccess(task.projectId, actor);

    const canApproveDirectly =
      isExecutive(actor) ||
      Boolean(member?.canReview) ||
      task.reviewerId === actor.id ||
      task.assignedById === actor.id;

    if (
      dto.status &&
      ['APPROVED', 'COMPLETED'].includes(dto.status) &&
      !canApproveDirectly
    ) {
      throw new ForbiddenException(
        'Only the assigned reviewer, project leader, or executive can mark a task Approved/Completed.',
      );
    }

    const updated = await this.prisma.task.update({
      where: { id: taskId },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.deadline !== undefined
          ? { deadline: dto.deadline ? new Date(dto.deadline) : null }
          : {}),
        ...(dto.weight && dto.weight > 0 ? { weight: Number(dto.weight) } : {}),
      },
    });

    await this.projects.recalculateProgress(task.projectId);
    await this.audit.logActivity({
      projectId: task.projectId,
      actorId: actor.id,
      entityType: 'TASK',
      entityId: taskId,
      action: 'TASK_UPDATED',
      description: `${actor.fullName} updated ${task.taskCode} status to ${updated.status}`,
    });
    this.excel.scheduleSync('task_updated');
    return updated;
  }

  async addComment(
    taskId: string,
    body: string,
    linkUrl: string | undefined,
    actor: AuthUser,
  ) {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Task not found.');
    await this.projects.assertProjectAccess(task.projectId, actor);

    const comment = await this.prisma.taskComment.create({
      data: {
        taskId,
        authorId: actor.id,
        body: body.trim(),
        linkUrl: linkUrl?.trim() || '',
      },
      include: { author: { select: { id: true, fullName: true, accountType: true } } },
    });
    return comment;
  }

  async submitWork(
    taskId: string,
    dto: {
      notes?: string;
      githubUrl?: string;
      demoUrl?: string;
      driveLink?: string;
    },
    files: Array<Express.Multer.File>,
    actor: AuthUser,
  ) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        project: true,
        reviewer: { select: { id: true, fullName: true, email: true } },
        assignedBy: { select: { id: true, fullName: true, email: true } },
      },
    });
    if (!task) throw new NotFoundException('Task not found.');
    await this.projects.assertProjectAccess(task.projectId, actor);

    const latestSub = await this.prisma.submission.findFirst({
      where: { taskId },
      orderBy: { versionNumber: 'desc' },
    });
    const nextVersion = (latestSub?.versionNumber || 0) + 1;

    const submission = await this.prisma.submission.create({
      data: {
        taskId,
        submittedById: actor.id,
        versionNumber: nextVersion,
        notes: dto.notes || '',
        githubUrl: dto.githubUrl || '',
        demoUrl: dto.demoUrl || '',
        driveLink: dto.driveLink || '',
        status: 'SUBMITTED',
      },
    });

    // Store uploaded files inside organized Drive path:
    // drive/Projects/<PROJECT_CODE>/Submissions/<TASK_CODE>/v<N>_<filename>
    for (const f of files || []) {
      validateUploadedFile(f);
    }
    this.drive.ensureProjectFolders(task.project.projectCode);
    const folderRel = `Projects/${sanitizeFolderName(task.project.projectCode)}/Submissions/${sanitizeFolderName(task.taskCode)}`;
    const existingDocCount = await this.prisma.document.count();

    for (let i = 0; i < (files || []).length; i++) {
      const f = files[i];
      const saved = this.drive.saveBuffer(
        folderRel,
        f.originalname,
        f.buffer,
        `v${nextVersion}`,
      );
      const docCode = `SR-DOC-${String(existingDocCount + i + 1).padStart(4, '0')}`;
      const docRecord = await this.prisma.document.create({
        data: {
          docCode,
          originalName: f.originalname,
          storedName: saved.storedName,
          storagePath: saved.storagePath,
          category: 'SUBMISSION',
          mimeType: f.mimetype || 'application/octet-stream',
          sizeBytes: saved.sizeBytes,
          version: nextVersion,
          accessScope: 'PROJECT_MEMBERS',
          projectId: task.projectId,
          taskId: task.id,
          uploadedById: actor.id,
          description: `Submission v${nextVersion} for ${task.taskCode}`,
        },
      });
      await this.prisma.submissionFile.create({
        data: { submissionId: submission.id, documentId: docRecord.id },
      });
    }

    await this.prisma.task.update({
      where: { id: taskId },
      data: { status: 'SUBMITTED_FOR_REVIEW' },
    });

    await this.audit.logActivity({
      projectId: task.projectId,
      actorId: actor.id,
      entityType: 'SUBMISSION',
      entityId: submission.id,
      action: 'WORK_SUBMITTED',
      description: `${actor.fullName} submitted v${nextVersion} for ${task.taskCode} (${files?.length || 0} file(s))`,
    });

    const reviewer = task.reviewer || task.assignedBy;
    if (reviewer) {
      await this.notifications.notifyUser({
        userId: reviewer.id,
        eventType: 'TASK_SUBMITTED',
        title: `Submission v${nextVersion} ready for review: ${task.taskCode}`,
        message: `${actor.fullName} submitted work (v${nextVersion}) for "${task.title}" in ${task.project.title}.`,
        linkPath: `/tasks/${task.id}`,
        emailTo: reviewer.email,
        emailCc: actor.email,
      });
    }

    this.excel.scheduleSync('work_submitted');

    return this.prisma.submission.findUnique({
      where: { id: submission.id },
      include: { files: { include: { document: true } } },
    });
  }

  async reviewSubmission(
    taskId: string,
    submissionId: string,
    decision: 'APPROVED' | 'REVISION_REQUIRED',
    feedback: string,
    actor: AuthUser,
  ) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { project: true },
    });
    if (!task) throw new NotFoundException('Task not found.');
    const { member } = await this.projects.assertProjectAccess(task.projectId, actor);

    const canReview =
      isExecutive(actor) ||
      Boolean(member?.canReview) ||
      task.reviewerId === actor.id ||
      task.assignedById === actor.id;

    if (!canReview) {
      throw new ForbiddenException(
        'You do not have review permission for this task.',
      );
    }

    const sub = await this.prisma.submission.findFirst({
      where: { id: submissionId, taskId },
      include: { submittedBy: { select: { id: true, fullName: true, email: true } } },
    });
    if (!sub) throw new NotFoundException('Submission not found.');

    const updatedSub = await this.prisma.submission.update({
      where: { id: submissionId },
      data: {
        status: decision,
        feedback: feedback || '',
        reviewerId: actor.id,
        reviewedAt: new Date(),
      },
    });

    await this.prisma.task.update({
      where: { id: taskId },
      data: {
        status: decision === 'APPROVED' ? 'COMPLETED' : 'REVISION_REQUIRED',
      },
    });

    const newProgress = await this.projects.recalculateProgress(task.projectId);

    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: decision === 'APPROVED' ? 'SUBMISSION_APPROVED' : 'SUBMISSION_REVISION_REQUESTED',
      targetType: 'SUBMISSION',
      targetId: `${task.taskCode}-v${sub.versionNumber}`,
      metadata: { feedback, newProjectProgress: newProgress },
    });
    await this.audit.logActivity({
      projectId: task.projectId,
      actorId: actor.id,
      entityType: 'SUBMISSION',
      entityId: submissionId,
      action: decision === 'APPROVED' ? 'SUBMISSION_APPROVED' : 'REVISION_REQUESTED',
      description: `${actor.fullName} marked ${task.taskCode} v${sub.versionNumber} as ${decision}. Project progress: ${newProgress}%`,
    });

    await this.notifications.notifyUser({
      userId: sub.submittedById,
      eventType: decision === 'APPROVED' ? 'TASK_APPROVED' : 'TASK_REVISION',
      title:
        decision === 'APPROVED'
          ? `Approved: ${task.taskCode} v${sub.versionNumber}`
          : `Revision required: ${task.taskCode} v${sub.versionNumber}`,
      message: `${actor.fullName} reviewed "${task.title}" (v${sub.versionNumber}): ${decision}.\nFeedback: ${feedback || 'None provided.'}`,
      linkPath: `/tasks/${taskId}`,
      emailTo: sub.submittedBy.email,
      emailCc: this.notifications.getCompanyEmail(),
    });

    this.excel.scheduleSync('submission_reviewed');
    return { submission: updatedSub, projectProgress: newProgress };
  }
}
