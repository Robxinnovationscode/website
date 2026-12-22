import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../drive/drive.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser, ENGINEERING_LIFECYCLE_STAGES, isAdminOrHr, ROLES } from '../common/constants';

@Injectable()
export class InternshipsService {
  constructor(
    private prisma: PrismaService,
    private drive: DriveService,
    private excel: ExcelSyncService,
    private audit: AuditService,
    private notifications: NotificationsService,
  ) {}

  listBatches() {
    return this.prisma.internshipBatch.findMany({
      include: {
        teams: {
          include: {
            mentors: { include: { mentor: { select: { id: true, fullName: true, email: true } } } },
            members: { include: { user: { select: { id: true, fullName: true, email: true } } } },
            invites: { orderBy: { createdAt: 'desc' } },
          },
        },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async createBatch(
    dto: {
      title: string;
      description?: string;
      positions?: string;
      capacity?: number;
      startDate: string;
      endDate: string;
    },
    actor: AuthUser,
  ) {
    const count = await this.prisma.internshipBatch.count();
    const batchCode = `SR-BATCH-${new Date().getFullYear()}-${String(count + 1).padStart(2, '0')}`;
    const batch = await this.prisma.internshipBatch.create({
      data: {
        batchCode,
        title: dto.title.trim(),
        description: dto.description || '',
        positions: dto.positions || '',
        capacity: dto.capacity || 20,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
      },
    });
    await this.audit.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INTERNSHIP_BATCH_CREATED',
      targetType: 'INTERNSHIP_BATCH',
      targetId: batchCode,
    });
    this.excel.scheduleSync('internship_batch_created');
    return batch;
  }

  async createTeam(
    dto: {
      batchId: string;
      name: string;
      description?: string;
      mentorIds?: string[];
      projectTitle?: string;
    },
    actor: AuthUser,
  ) {
    const batch = await this.prisma.internshipBatch.findUnique({ where: { id: dto.batchId } });
    if (!batch) throw new NotFoundException('Internship batch not found.');

    const teamCount = await this.prisma.internshipTeam.count();
    const teamCode = `SR-TEAM-${String(teamCount + 1).padStart(3, '0')}`;

    // Create a dedicated internship project in the shared Project module (Rule 14.1A: shared infra, separate ownership)
    const projCount = await this.prisma.project.count();
    const projectCode = `SR-INT-${new Date().getFullYear()}-${String(projCount + 1).padStart(3, '0')}`;
    const leadMentorId = dto.mentorIds?.[0] || null;

    const project = await this.prisma.project.create({
      data: {
        projectCode,
        title: dto.projectTitle?.trim() || `${dto.name.trim()} (Internship Project)`,
        category: 'Internship Programme',
        description: dto.description || `Internship team project for ${batch.title}`,
        status: 'IN_PROGRESS',
        visibility: 'INTERNAL',
        createdById: actor.id,
        managerId: actor.id,
        leaderId: leadMentorId,
        stages: {
          create: ENGINEERING_LIFECYCLE_STAGES.map((name, i) => ({
            stageOrder: i + 1,
            name,
            status: i === 0 ? 'IN_PROGRESS' : 'NOT_STARTED',
            ownerId: leadMentorId,
          })),
        },
        members: {
          create: (dto.mentorIds || []).map((uid) => ({
            userId: uid,
            projectRole: 'PROJECT_LEADER',
            canDelegate: true,
            canReview: true,
          })),
        },
      },
    });
    this.drive.ensureProjectFolders(projectCode);

    const team = await this.prisma.internshipTeam.create({
      data: {
        batchId: dto.batchId,
        teamCode,
        name: dto.name.trim(),
        projectId: project.id,
        description: dto.description || '',
        mentors: {
          create: (dto.mentorIds || []).map((mentorId) => ({ mentorId })),
        },
      },
      include: {
        mentors: { include: { mentor: { select: { id: true, fullName: true, email: true } } } },
      },
    });

    // Auto-generate initial joining code
    const invite = await this.generateInvite(team.id, { maxUses: 10 }, actor);

    for (const m of team.mentors) {
      await this.notifications.notifyUser({
        userId: m.mentorId,
        eventType: 'MENTOR_ASSIGNED',
        title: `Assigned as Mentor: ${team.name} (${teamCode})`,
        message: `You have been assigned to mentor "${team.name}" in ${batch.title}. Team joining code: ${invite.code}`,
        linkPath: '/mentor',
        emailTo: m.mentor.email,
        emailCc: this.notifications.getCompanyEmail(),
      });
    }

    this.excel.scheduleSync('internship_team_created');
    return { team, invite, project };
  }

  async generateInvite(
    teamId: string,
    dto: { maxUses?: number; expiresInDays?: number },
    actor: AuthUser,
  ) {
    const team = await this.prisma.internshipTeam.findUnique({ where: { id: teamId } });
    if (!team) throw new NotFoundException('Internship team not found.');

    const isAssignedMentor = await this.prisma.mentorAssignment.findUnique({
      where: { teamId_mentorId: { teamId, mentorId: actor.id } },
    });
    if (!isAdminOrHr(actor) && !isAssignedMentor) {
      throw new ForbiddenException('Only HR/CEO or assigned mentors can generate team joining codes.');
    }

    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const code = `SR-${part1}-${part2}`;
    const expiresAt = dto.expiresInDays
      ? new Date(Date.now() + dto.expiresInDays * 86400000)
      : new Date(Date.now() + 30 * 86400000);

    const invite = await this.prisma.teamInvite.create({
      data: {
        teamId,
        code,
        maxUses: dto.maxUses || 10,
        expiresAt,
      },
    });
    this.excel.scheduleSync('team_invite_created');
    return invite;
  }

  async joinTeamByCode(code: string, actor: AuthUser) {
    const normalized = code.trim().toUpperCase();
    const invite = await this.prisma.teamInvite.findUnique({
      where: { code: normalized },
      include: { team: { include: { batch: true, mentors: { include: { mentor: true } } } } },
    });
    if (!invite || !invite.isActive) {
      throw new BadRequestException('Invalid or inactive joining code.');
    }
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      throw new BadRequestException('This joining code has expired.');
    }
    if (invite.usedCount >= invite.maxUses) {
      throw new BadRequestException('This joining code has reached its redemption limit.');
    }

    const existing = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: invite.teamId, userId: actor.id } },
    });
    if (existing) {
      return { ok: true, message: 'You are already a member of this team.', team: invite.team };
    }

    await this.prisma.teamMember.create({
      data: { teamId: invite.teamId, userId: actor.id },
    });
    await this.prisma.teamInvite.update({
      where: { id: invite.id },
      data: { usedCount: { increment: 1 } },
    });

    if (invite.team.projectId) {
      await this.prisma.projectMember.upsert({
        where: { projectId_userId: { projectId: invite.team.projectId, userId: actor.id } },
        update: {},
        create: { projectId: invite.team.projectId, userId: actor.id, projectRole: 'MEMBER' },
      });
    }

    for (const m of invite.team.mentors) {
      await this.notifications.notifyUser({
        userId: m.mentorId,
        eventType: 'INTERN_JOINED',
        title: `New intern joined ${invite.team.name}`,
        message: `${actor.fullName} (${actor.email}) joined team ${invite.team.teamCode} using code ${normalized}.`,
        linkPath: '/mentor',
        emailTo: m.mentor.email,
      });
    }

    this.excel.scheduleSync('intern_joined_team');
    return { ok: true, message: `Joined ${invite.team.name} (${invite.team.batch.title})!`, team: invite.team };
  }

  async getInternDashboard(actor: AuthUser) {
    const memberships = await this.prisma.teamMember.findMany({
      where: { userId: actor.id },
      include: {
        team: {
          include: {
            batch: true,
            mentors: { include: { mentor: { select: { id: true, fullName: true, email: true } } } },
          },
        },
      },
    });
    const projectIds = memberships.map((m) => m.team.projectId).filter(Boolean) as string[];
    const [projects, tasks, reports] = await Promise.all([
      projectIds.length > 0
        ? this.prisma.project.findMany({ where: { id: { in: projectIds } } })
        : [],
      this.prisma.task.findMany({
        where: { assignees: { some: { userId: actor.id } } },
        include: { project: { select: { id: true, projectCode: true, title: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.dailyReport.findMany({
        where: { userId: actor.id },
        orderBy: { reportDate: 'desc' },
        take: 15,
      }),
    ]);

    return { memberships, projects, tasks, reports };
  }

  async getMentorDashboard(actor: AuthUser) {
    const whereTeams = isAdminOrHr(actor)
      ? {}
      : { mentors: { some: { mentorId: actor.id } } };

    const teams = await this.prisma.internshipTeam.findMany({
      where: whereTeams,
      include: {
        batch: true,
        mentors: { include: { mentor: { select: { id: true, fullName: true, email: true } } } },
        members: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        invites: { where: { isActive: true }, orderBy: { createdAt: 'desc' } },
      },
    });

    const projectIds = teams.map((t) => t.projectId).filter(Boolean) as string[];
    const [projects, pendingReviews] = await Promise.all([
      projectIds.length > 0
        ? this.prisma.project.findMany({
            where: { id: { in: projectIds } },
            include: { _count: { select: { tasks: true } } },
          })
        : [],
      projectIds.length > 0
        ? this.prisma.task.findMany({
            where: { projectId: { in: projectIds }, status: 'SUBMITTED_FOR_REVIEW' },
            include: {
              project: { select: { id: true, projectCode: true, title: true } },
              assignees: { include: { user: { select: { id: true, fullName: true } } } },
            },
          })
        : [],
    ]);

    return { teams, projects, pendingReviews };
  }

  async updateInternCompletion(
    memberId: string,
    dto: { completionStatus?: string; certificateStatus?: string; mentorAssessment?: string },
    actor: AuthUser,
  ) {
    const member = await this.prisma.teamMember.findUnique({
      where: { id: memberId },
      include: { team: { include: { mentors: true } }, user: true },
    });
    if (!member) throw new NotFoundException('Intern membership not found.');

    const isMentor = member.team.mentors.some((m) => m.mentorId === actor.id);
    if (!isAdminOrHr(actor) && !isMentor) {
      throw new ForbiddenException('Not authorized to assess this intern.');
    }
    if (dto.certificateStatus === 'ISSUED' && !isAdminOrHr(actor)) {
      throw new ForbiddenException('Only CEO or HR can approve and issue completion certificates.');
    }

    let certPath = member.certificatePath;
    if (dto.certificateStatus === 'ISSUED' && !certPath) {
      const content = [
        'STANDALONE ROBOTICS PVT. LTD. — INTERNSHIP COMPLETION CERTIFICATE',
        `Recipient: ${member.user.fullName} (${member.user.email})`,
        `Team: ${member.team.name} (${member.team.teamCode})`,
        `Assessment: ${dto.mentorAssessment || member.mentorAssessment || 'Completed satisfactorily.'}`,
        `Approved By: ${actor.fullName} on ${new Date().toISOString().slice(0, 10)}`,
      ].join('\n');
      const saved = this.drive.saveBuffer(
        'Internships/Certificates',
        `${member.team.teamCode}_${member.user.fullName}_Certificate.txt`,
        Buffer.from(content, 'utf8'),
      );
      certPath = saved.storagePath;
    }

    const updated = await this.prisma.teamMember.update({
      where: { id: memberId },
      data: {
        ...(dto.completionStatus ? { completionStatus: dto.completionStatus } : {}),
        ...(dto.certificateStatus ? { certificateStatus: dto.certificateStatus } : {}),
        ...(dto.mentorAssessment !== undefined ? { mentorAssessment: dto.mentorAssessment } : {}),
        ...(certPath ? { certificatePath: certPath } : {}),
      },
    });

    if (dto.certificateStatus === 'ISSUED') {
      await this.notifications.notifyUser({
        userId: member.userId,
        eventType: 'INTERNSHIP_COMPLETED',
        title: 'Internship Completion Certificate Issued',
        message: `Congratulations! Your internship completion for ${member.team.name} has been approved by ${actor.fullName}.`,
        linkPath: '/intern',
        emailTo: member.user.email,
        emailCc: this.notifications.getCompanyEmail(),
      });
    }

    this.excel.scheduleSync('intern_completion_updated');
    return updated;
  }
}
