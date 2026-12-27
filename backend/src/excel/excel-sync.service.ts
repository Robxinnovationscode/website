import { Injectable, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../drive/drive.service';

const NAVY = '0F2747';
const BLUE = '0B66B2';
const SOFT = 'F2F5F9';
const TINT = 'DCEBF8';
const AMBER = 'F5A200';
const LINE = 'D8E1EC';

@Injectable()
export class ExcelSyncService {
  private readonly logger = new Logger(ExcelSyncService.name);
  private writeChain: Promise<any> = Promise.resolve();
  private lastSyncedAt: Date | null = null;

  constructor(
    private prisma: PrismaService,
    private drive: DriveService,
  ) {}

  getLastSyncedAt(): string | null {
    return this.lastSyncedAt ? this.lastSyncedAt.toISOString() : null;
  }

  /**
   * Serialized non-blocking sync so concurrent requests never corrupt the workbook.
   */
  scheduleSync(reason = 'mutation'): void {
    this.writeChain = this.writeChain
      .then(() => this.syncNow(reason))
      .catch((err) => {
        this.logger.warn(`Excel sync warning (${reason}): ${err.message}`);
      });
  }

  async syncNow(reason = 'manual'): Promise<{
    filePath: string;
    relativePath: string;
    syncedAt: string;
    sheetCount: number;
    warning?: string;
  }> {
    const [
      users,
      departments,
      employees,
      projects,
      projectMembers,
      projectStages,
      tasks,
      taskAssignees,
      submissions,
      documents,
      enquiries,
      notifications,
      emailLogs,
      activityLogs,
      auditLogs,
      dailyReports,
      batches,
      teams,
      teamMembers,
      applications,
      clients,
      projectUpdates,
      workSessions,
      cmsContent,
      workspaceMessages,
      certificates,
    ] = await Promise.all([
      this.prisma.user.findMany({
        include: { userRoles: { include: { role: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.department.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.employeeProfile.findMany({
        include: {
          user: true,
          department: true,
          reportingManager: { include: { user: true } },
        },
        orderBy: { employeeCode: 'asc' },
      }),
      this.prisma.project.findMany({
        include: { manager: true, leader: true, createdBy: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.projectMember.findMany({
        include: { project: true, user: true },
        orderBy: { joinedAt: 'asc' },
      }),
      this.prisma.projectStage.findMany({
        include: { project: true, owner: true },
        orderBy: [{ projectId: 'asc' }, { stageOrder: 'asc' }],
      }),
      this.prisma.task.findMany({
        include: {
          project: true,
          stage: true,
          assignedBy: true,
          reviewer: true,
          parentTask: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.taskAssignee.findMany({
        include: { task: true, user: true },
        orderBy: { assignedAt: 'asc' },
      }),
      this.prisma.submission.findMany({
        include: { task: { include: { project: true } }, submittedBy: true, reviewer: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.document.findMany({
        include: { project: true, task: true, uploadedBy: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.enquiry.findMany({
        include: { assignedTo: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.findMany({
        include: { user: true },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.emailLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.activityLog.findMany({
        include: { project: true, actor: true },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.dailyReport.findMany({
        include: { user: true },
        orderBy: { reportDate: 'desc' },
        take: 500,
      }),
      this.prisma.internshipBatch.findMany({ orderBy: { startDate: 'desc' } }),
      this.prisma.internshipTeam.findMany({
        include: { batch: true, mentors: { include: { mentor: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.teamMember.findMany({
        include: { team: true, user: true },
        orderBy: { joinedAt: 'desc' },
      }),
      this.prisma.application.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.client.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.projectUpdate.findMany({
        include: { clientProject: { include: { client: true } }, author: true, approvedBy: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.workSession.findMany({
        include: { user: true },
        orderBy: { startedAt: 'desc' },
        take: 500,
      }),
      this.prisma.websiteContent.findMany({ orderBy: { sectionKey: 'asc' } }),
      this.prisma.workspaceMessage.findMany({
        include: { author: true },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.certificateRecord.findMany({
        orderBy: { serialNumber: 'asc' },
      }),
    ]);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Standalone Robotics Platform';
    wb.created = new Date();
    wb.modified = new Date();

    const now = new Date();
    const fmtDate = (d?: Date | null) =>
      d ? d.toISOString().replace('T', ' ').slice(0, 19) : '';

    // 1. Overview KPI sheet
    const ov = wb.addWorksheet('Overview', {
      properties: { tabColor: { argb: NAVY } },
    });
    ov.columns = [
      { width: 32 },
      { width: 22 },
      { width: 46 },
    ];
    ov.mergeCells('A1:C1');
    const titleCell = ov.getCell('A1');
    titleCell.value = 'STANDALONE ROBOTICS PVT. LTD. — MASTER EXCEL DATABASE';
    titleCell.font = { bold: true, size: 15, color: { argb: 'FFFFFF' }, name: 'Calibri' };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ov.getRow(1).height = 36;

    ov.mergeCells('A2:C2');
    const subCell = ov.getCell('A2');
    subCell.value = `Live-synced multi-sheet database mirror  |  Last sync (${reason}): ${fmtDate(now)} UTC  |  Passwords omitted for security`;
    subCell.font = { italic: true, size: 10, color: { argb: NAVY } };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TINT } };
    subCell.alignment = { vertical: 'middle', indent: 1 };
    ov.getRow(2).height = 22;

    ov.addRow([]);
    const ovHeader = ov.addRow(['Metric / Sheet', 'Record Count', 'Description']);
    this.styleHeaderRow(ovHeader, BLUE);

    const kpis: Array<[string, number, string]> = [
      ['Users (No password hashes)', users.length, 'Central identity directory across all portals'],
      ['Employees', employees.length, 'Active and historical employee profiles'],
      ['Departments', departments.length, 'Organizational departments'],
      ['Projects', projects.length, 'All company and client engineering projects'],
      ['Project Members', projectMembers.length, 'Project-specific roles & delegation permissions'],
      ['Project Lifecycle Stages', projectStages.length, '8-phase engineering lifecycle tracking'],
      ['Tasks & Subtasks', tasks.length, 'All assigned and delegated tasks'],
      ['Pending Task Reviews', tasks.filter((t) => t.status === 'SUBMITTED_FOR_REVIEW').length, 'Tasks awaiting reviewer approval'],
      ['Completed / Approved Tasks', tasks.filter((t) => t.status === 'APPROVED' || t.status === 'COMPLETED').length, 'Verified completed deliverables'],
      ['Submissions (Versioned)', submissions.length, 'All versioned code/file/link submissions'],
      ['Drive Documents', documents.length, 'Files indexed in drive/ (Word, Excel, Code, PDF, CAD)'],
      ['Enquiries (CRM)', enquiries.length, 'Public website & business enquiries'],
      ['Notifications', notifications.length, 'In-app event notifications'],
      ['Email Logs', emailLogs.length, 'Automated email queue/delivery records (standalonerobotics@gmail.com)'],
      ['Activity Logs', activityLogs.length, 'Project & task activity history'],
      ['Audit Logs', auditLogs.length, 'Security-sensitive administrative changes'],
    ];

    kpis.forEach((row, idx) => {
      const r = ov.addRow(row);
      this.styleDataRow(r, idx % 2 === 1);
      r.getCell(2).font = { bold: true, color: { argb: NAVY } };
      r.getCell(2).alignment = { horizontal: 'center' };
    });

    // Helper to add a styled table sheet
    const addSheet = (
      name: string,
      tabColor: string,
      columns: Array<{ header: string; key: string; width: number }>,
      rows: Array<Record<string, any>>,
    ) => {
      const ws = wb.addWorksheet(name, {
        properties: { tabColor: { argb: tabColor } },
        views: [{ state: 'frozen', ySplit: 1 }],
      });
      ws.columns = columns;
      this.styleHeaderRow(ws.getRow(1), NAVY);
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: columns.length },
      };
      rows.forEach((data, idx) => {
        const row = ws.addRow(data);
        this.styleDataRow(row, idx % 2 === 1);
      });
    };

    // 2. Users (NEVER include passwordHash!)
    addSheet(
      'Users',
      BLUE,
      [
        { header: 'User ID', key: 'id', width: 38 },
        { header: 'Full Name', key: 'fullName', width: 26 },
        { header: 'Email', key: 'email', width: 32 },
        { header: 'Account Type', key: 'accountType', width: 16 },
        { header: 'Roles', key: 'roles', width: 28 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Email Verified', key: 'verified', width: 14 },
        { header: 'Last Login', key: 'lastLogin', width: 20 },
        { header: 'Created At', key: 'createdAt', width: 20 },
      ],
      users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        accountType: u.accountType,
        roles: u.userRoles.map((r) => r.role.name).join(', '),
        status: u.accountStatus,
        verified: u.emailVerified ? 'Yes' : 'No',
        lastLogin: fmtDate(u.lastLoginAt),
        createdAt: fmtDate(u.createdAt),
      })),
    );

    // 3. Employees
    addSheet(
      'Employees',
      BLUE,
      [
        { header: 'Employee ID', key: 'code', width: 15 },
        { header: 'Full Name', key: 'fullName', width: 26 },
        { header: 'Company Email', key: 'email', width: 32 },
        { header: 'Designation', key: 'designation', width: 34 },
        { header: 'Department', key: 'department', width: 26 },
        { header: 'Phone', key: 'phone', width: 18 },
        { header: 'Reporting Manager', key: 'manager', width: 24 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Join Date', key: 'joinDate', width: 16 },
      ],
      employees.map((e) => ({
        code: e.employeeCode,
        fullName: e.user.fullName,
        email: e.user.email,
        designation: e.designation,
        department: e.department?.name || '',
        phone: e.phone,
        manager: e.reportingManager?.user.fullName || '',
        status: e.status,
        joinDate: e.joinDate.toISOString().slice(0, 10),
      })),
    );

    // 4. Departments
    addSheet(
      'Departments',
      '3C5A85',
      [
        { header: 'Code', key: 'code', width: 14 },
        { header: 'Department Name', key: 'name', width: 30 },
        { header: 'Description', key: 'description', width: 52 },
        { header: 'Created At', key: 'createdAt', width: 20 },
      ],
      departments.map((d) => ({
        code: d.code,
        name: d.name,
        description: d.description,
        createdAt: fmtDate(d.createdAt),
      })),
    );

    // 5. Projects
    addSheet(
      'Projects',
      AMBER,
      [
        { header: 'Project Code', key: 'code', width: 18 },
        { header: 'Project Title', key: 'title', width: 34 },
        { header: 'Category', key: 'category', width: 24 },
        { header: 'Client Name', key: 'client', width: 24 },
        { header: 'Priority', key: 'priority', width: 12 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Visibility', key: 'visibility', width: 18 },
        { header: 'Progress (%)', key: 'progress', width: 14 },
        { header: 'Manager', key: 'manager', width: 24 },
        { header: 'Project Leader', key: 'leader', width: 24 },
        { header: 'Start Date', key: 'startDate', width: 14 },
        { header: 'Target Date', key: 'targetDate', width: 14 },
        { header: 'Description', key: 'description', width: 48 },
      ],
      projects.map((p) => ({
        code: p.projectCode,
        title: p.title,
        category: p.category,
        client: p.clientName,
        priority: p.priority,
        status: p.status,
        visibility: p.visibility,
        progress: Number(p.progressPercent.toFixed(1)),
        manager: p.manager?.fullName || '',
        leader: p.leader?.fullName || '',
        startDate: p.startDate ? p.startDate.toISOString().slice(0, 10) : '',
        targetDate: p.targetDate ? p.targetDate.toISOString().slice(0, 10) : '',
        description: p.description,
      })),
    );

    // 6. Project Members
    addSheet(
      'Project_Members',
      AMBER,
      [
        { header: 'Project Code', key: 'projectCode', width: 18 },
        { header: 'Project Title', key: 'projectTitle', width: 32 },
        { header: 'Member Name', key: 'member', width: 26 },
        { header: 'Email', key: 'email', width: 32 },
        { header: 'Project Role', key: 'role', width: 18 },
        { header: 'Can Delegate', key: 'canDelegate', width: 14 },
        { header: 'Can Review', key: 'canReview', width: 14 },
        { header: 'Joined At', key: 'joinedAt', width: 20 },
      ],
      projectMembers.map((m) => ({
        projectCode: m.project.projectCode,
        projectTitle: m.project.title,
        member: m.user.fullName,
        email: m.user.email,
        role: m.projectRole,
        canDelegate: m.canDelegate ? 'Yes' : 'No',
        canReview: m.canReview ? 'Yes' : 'No',
        joinedAt: fmtDate(m.joinedAt),
      })),
    );

    // 7. Project Stages
    addSheet(
      'Project_Stages',
      AMBER,
      [
        { header: 'Project Code', key: 'projectCode', width: 18 },
        { header: 'Order', key: 'order', width: 8 },
        { header: 'Lifecycle Stage', key: 'name', width: 30 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Owner', key: 'owner', width: 24 },
        { header: 'Target Date', key: 'targetDate', width: 14 },
      ],
      projectStages.map((s) => ({
        projectCode: s.project.projectCode,
        order: s.stageOrder,
        name: s.name,
        status: s.status,
        owner: s.owner?.fullName || '',
        targetDate: s.targetDate ? s.targetDate.toISOString().slice(0, 10) : '',
      })),
    );

    // 8. Tasks
    addSheet(
      'Tasks',
      '0B8A6B',
      [
        { header: 'Task Code', key: 'code', width: 15 },
        { header: 'Project Code', key: 'projectCode', width: 18 },
        { header: 'Stage', key: 'stage', width: 26 },
        { header: 'Parent Task', key: 'parent', width: 15 },
        { header: 'Task Title', key: 'title', width: 36 },
        { header: 'Priority', key: 'priority', width: 12 },
        { header: 'Status', key: 'status', width: 22 },
        { header: 'Weight', key: 'weight', width: 10 },
        { header: 'Assigned By', key: 'assignedBy', width: 24 },
        { header: 'Reviewer', key: 'reviewer', width: 24 },
        { header: 'Deadline', key: 'deadline', width: 14 },
        { header: 'Updated At', key: 'updatedAt', width: 20 },
      ],
      tasks.map((t) => ({
        code: t.taskCode,
        projectCode: t.project.projectCode,
        stage: t.stage?.name || '',
        parent: t.parentTask?.taskCode || '',
        title: t.title,
        priority: t.priority,
        status: t.status,
        weight: t.weight,
        assignedBy: t.assignedBy.fullName,
        reviewer: t.reviewer?.fullName || '',
        deadline: t.deadline ? t.deadline.toISOString().slice(0, 10) : '',
        updatedAt: fmtDate(t.updatedAt),
      })),
    );

    // 9. Task Assignees
    addSheet(
      'Task_Assignees',
      '0B8A6B',
      [
        { header: 'Task Code', key: 'taskCode', width: 15 },
        { header: 'Task Title', key: 'taskTitle', width: 36 },
        { header: 'Assignee Name', key: 'assignee', width: 26 },
        { header: 'Email', key: 'email', width: 32 },
        { header: 'Assigned At', key: 'assignedAt', width: 20 },
      ],
      taskAssignees.map((a) => ({
        taskCode: a.task.taskCode,
        taskTitle: a.task.title,
        assignee: a.user.fullName,
        email: a.user.email,
        assignedAt: fmtDate(a.assignedAt),
      })),
    );

    // 10. Submissions
    addSheet(
      'Submissions',
      '0B8A6B',
      [
        { header: 'Project Code', key: 'projectCode', width: 18 },
        { header: 'Task Code', key: 'taskCode', width: 15 },
        { header: 'Version', key: 'version', width: 10 },
        { header: 'Submitted By', key: 'author', width: 24 },
        { header: 'Status', key: 'status', width: 18 },
        { header: 'GitHub URL', key: 'github', width: 36 },
        { header: 'Drive Link', key: 'driveLink', width: 30 },
        { header: 'Notes', key: 'notes', width: 42 },
        { header: 'Reviewer', key: 'reviewer', width: 22 },
        { header: 'Feedback', key: 'feedback', width: 42 },
        { header: 'Submitted At', key: 'createdAt', width: 20 },
        { header: 'Reviewed At', key: 'reviewedAt', width: 20 },
      ],
      submissions.map((s) => ({
        projectCode: s.task.project.projectCode,
        taskCode: s.task.taskCode,
        version: `v${s.versionNumber}`,
        author: s.submittedBy.fullName,
        status: s.status,
        github: s.githubUrl,
        driveLink: s.driveLink,
        notes: s.notes,
        reviewer: s.reviewer?.fullName || '',
        feedback: s.feedback,
        createdAt: fmtDate(s.createdAt),
        reviewedAt: fmtDate(s.reviewedAt),
      })),
    );

    // 11. Documents (Drive Index)
    addSheet(
      'Documents',
      '5A6678',
      [
        { header: 'Doc Code', key: 'code', width: 15 },
        { header: 'Original File Name', key: 'originalName', width: 34 },
        { header: 'Category', key: 'category', width: 18 },
        { header: 'Drive Path', key: 'path', width: 50 },
        { header: 'Project Code', key: 'projectCode', width: 18 },
        { header: 'Task Code', key: 'taskCode', width: 15 },
        { header: 'Size (KB)', key: 'sizeKb', width: 12 },
        { header: 'Access Scope', key: 'scope', width: 18 },
        { header: 'Uploaded By', key: 'uploadedBy', width: 24 },
        { header: 'Uploaded At', key: 'createdAt', width: 20 },
      ],
      documents.map((d) => ({
        code: d.docCode,
        originalName: d.originalName,
        category: d.category,
        path: `drive/${d.storagePath}`,
        projectCode: d.project?.projectCode || '',
        taskCode: d.task?.taskCode || '',
        sizeKb: Number((d.sizeBytes / 1024).toFixed(1)),
        scope: d.accessScope,
        uploadedBy: d.uploadedBy?.fullName || 'System',
        createdAt: fmtDate(d.createdAt),
      })),
    );

    // 12. Enquiries
    addSheet(
      'Enquiries',
      'C96A00',
      [
        { header: 'Enquiry ID', key: 'code', width: 15 },
        { header: 'Name', key: 'name', width: 24 },
        { header: 'Email', key: 'email', width: 30 },
        { header: 'Phone', key: 'phone', width: 18 },
        { header: 'Company', key: 'company', width: 26 },
        { header: 'Area of Interest', key: 'interest', width: 28 },
        { header: 'Timeline', key: 'timeline', width: 18 },
        { header: 'Status', key: 'status', width: 18 },
        { header: 'Priority', key: 'priority', width: 12 },
        { header: 'Assigned To', key: 'assignedTo', width: 22 },
        { header: 'Details', key: 'details', width: 48 },
        { header: 'Remarks', key: 'remarks', width: 32 },
        { header: 'Received At', key: 'createdAt', width: 20 },
      ],
      enquiries.map((e) => ({
        code: e.enquiryCode,
        name: e.name,
        email: e.email,
        phone: e.phone,
        company: e.company,
        interest: e.interest,
        timeline: e.timeline,
        status: e.status,
        priority: e.priority,
        assignedTo: e.assignedTo?.fullName || '',
        details: e.details,
        remarks: e.remarks,
        createdAt: fmtDate(e.createdAt),
      })),
    );

    // 13. Notifications
    addSheet(
      'Notifications',
      '5A6678',
      [
        { header: 'Event Type', key: 'eventType', width: 22 },
        { header: 'Recipient', key: 'user', width: 24 },
        { header: 'Title', key: 'title', width: 34 },
        { header: 'Message', key: 'message', width: 52 },
        { header: 'Read', key: 'isRead', width: 8 },
        { header: 'Created At', key: 'createdAt', width: 20 },
      ],
      notifications.map((n) => ({
        eventType: n.eventType,
        user: n.user.fullName,
        title: n.title,
        message: n.message,
        isRead: n.isRead ? 'Yes' : 'No',
        createdAt: fmtDate(n.createdAt),
      })),
    );

    // 14. Email Logs
    addSheet(
      'Email_Logs',
      '5A6678',
      [
        { header: 'Event Type', key: 'eventType', width: 22 },
        { header: 'Recipient', key: 'recipient', width: 32 },
        { header: 'CC', key: 'cc', width: 32 },
        { header: 'Subject', key: 'subject', width: 42 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Preview', key: 'preview', width: 52 },
        { header: 'Created At', key: 'createdAt', width: 20 },
      ],
      emailLogs.map((l) => ({
        eventType: l.eventType,
        recipient: l.recipient,
        cc: l.cc,
        subject: l.subject,
        status: l.status,
        preview: l.bodyPreview,
        createdAt: fmtDate(l.createdAt),
      })),
    );

    // 15. Activity Logs
    addSheet(
      'Activity_Logs',
      '7A8899',
      [
        { header: 'Timestamp', key: 'createdAt', width: 20 },
        { header: 'Project Code', key: 'projectCode', width: 18 },
        { header: 'Actor', key: 'actor', width: 24 },
        { header: 'Entity', key: 'entityType', width: 14 },
        { header: 'Action', key: 'action', width: 22 },
        { header: 'Description', key: 'description', width: 60 },
      ],
      activityLogs.map((a) => ({
        createdAt: fmtDate(a.createdAt),
        projectCode: a.project?.projectCode || '',
        actor: a.actor?.fullName || 'System',
        entityType: a.entityType,
        action: a.action,
        description: a.description,
      })),
    );

    // 16. Audit Logs
    addSheet(
      'Audit_Logs',
      '8B2635',
      [
        { header: 'Timestamp', key: 'createdAt', width: 20 },
        { header: 'Actor Email', key: 'actorEmail', width: 30 },
        { header: 'Action', key: 'action', width: 26 },
        { header: 'Target Type', key: 'targetType', width: 16 },
        { header: 'Target ID', key: 'targetId', width: 36 },
        { header: 'Metadata (JSON)', key: 'metadata', width: 50 },
      ],
      auditLogs.map((a) => ({
        createdAt: fmtDate(a.createdAt),
        actorEmail: a.actorEmail,
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId,
        metadata: a.metadata,
      })),
    );

    // 17. Daily Reports
    addSheet(
      'Daily_Reports',
      '0B8A6B',
      [
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Employee / Intern', key: 'user', width: 24 },
        { header: 'Completed Today', key: 'completed', width: 44 },
        { header: 'Blockers', key: 'blockers', width: 32 },
        { header: 'Planned Next', key: 'planned', width: 36 },
      ],
      dailyReports.map((r) => ({
        date: r.reportDate,
        user: r.user.fullName,
        completed: r.completedWork,
        blockers: r.blockers,
        planned: r.plannedNext,
      })),
    );

    // 18. Internship Batches
    addSheet(
      'Internship_Batches',
      '7C3AED',
      [
        { header: 'Batch Code', key: 'code', width: 20 },
        { header: 'Title', key: 'title', width: 34 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Capacity', key: 'capacity', width: 10 },
        { header: 'Start Date', key: 'startDate', width: 14 },
        { header: 'End Date', key: 'endDate', width: 14 },
      ],
      batches.map((b) => ({
        code: b.batchCode,
        title: b.title,
        status: b.status,
        capacity: b.capacity,
        startDate: b.startDate.toISOString().slice(0, 10),
        endDate: b.endDate.toISOString().slice(0, 10),
      })),
    );

    // 19. Internship Teams
    addSheet(
      'Internship_Teams',
      '7C3AED',
      [
        { header: 'Team Code', key: 'code', width: 16 },
        { header: 'Batch', key: 'batch', width: 28 },
        { header: 'Team Name', key: 'name', width: 30 },
        { header: 'Mentor(s)', key: 'mentors', width: 30 },
      ],
      teams.map((t) => ({
        code: t.teamCode,
        batch: t.batch.title,
        name: t.name,
        mentors: t.mentors.map((m) => m.mentor.fullName).join(', '),
      })),
    );

    // 20. Intern Members
    addSheet(
      'Intern_Members',
      '7C3AED',
      [
        { header: 'Team Code', key: 'teamCode', width: 16 },
        { header: 'Intern Name', key: 'name', width: 24 },
        { header: 'Email', key: 'email', width: 30 },
        { header: 'Completion', key: 'completion', width: 16 },
        { header: 'Certificate', key: 'certificate', width: 14 },
        { header: 'Joined At', key: 'joinedAt', width: 20 },
      ],
      teamMembers.map((m) => ({
        teamCode: m.team.teamCode,
        name: m.user.fullName,
        email: m.user.email,
        completion: m.completionStatus,
        certificate: m.certificateStatus,
        joinedAt: fmtDate(m.joinedAt),
      })),
    );

    // 21. Recruitment Applications
    addSheet(
      'Applications',
      'C96A00',
      [
        { header: 'Ref ID', key: 'code', width: 16 },
        { header: 'Applicant', key: 'name', width: 24 },
        { header: 'Email', key: 'email', width: 30 },
        { header: 'Phone', key: 'phone', width: 16 },
        { header: 'Position', key: 'position', width: 28 },
        { header: 'College', key: 'college', width: 28 },
        { header: 'Status', key: 'status', width: 20 },
        { header: 'Applied At', key: 'createdAt', width: 20 },
      ],
      applications.map((a) => ({
        code: a.applicationCode,
        name: a.fullName,
        email: a.email,
        phone: a.phone,
        position: a.position,
        college: a.college,
        status: a.status,
        createdAt: fmtDate(a.createdAt),
      })),
    );

    // 22. Clients
    addSheet(
      'Clients',
      BLUE,
      [
        { header: 'Client Code', key: 'code', width: 15 },
        { header: 'Company', key: 'company', width: 28 },
        { header: 'Contact Name', key: 'contact', width: 24 },
        { header: 'Email', key: 'email', width: 30 },
        { header: 'Phone', key: 'phone', width: 16 },
        { header: 'Status', key: 'status', width: 14 },
      ],
      clients.map((c) => ({
        code: c.clientCode,
        company: c.companyName,
        contact: c.contactName,
        email: c.email,
        phone: c.phone,
        status: c.status,
      })),
    );

    // 23. Client Project Updates
    addSheet(
      'Client_Updates',
      BLUE,
      [
        { header: 'Client', key: 'client', width: 24 },
        { header: 'Title', key: 'title', width: 34 },
        { header: 'Milestone', key: 'milestone', width: 22 },
        { header: 'Status', key: 'status', width: 18 },
        { header: 'Author', key: 'author', width: 22 },
        { header: 'Approved By', key: 'approver', width: 22 },
      ],
      projectUpdates.map((u) => ({
        client: u.clientProject.client.companyName,
        title: u.title,
        milestone: u.milestoneName,
        status: u.status,
        author: u.author.fullName,
        approver: u.approvedBy?.fullName || '',
      })),
    );

    // 24. Work Sessions
    addSheet(
      'Work_Sessions',
      '3C5A85',
      [
        { header: 'Employee', key: 'user', width: 24 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Started At', key: 'startedAt', width: 20 },
        { header: 'Ended At', key: 'endedAt', width: 20 },
        { header: 'Duration (min)', key: 'minutes', width: 15 },
        { header: 'Paused (min)', key: 'paused', width: 14 },
      ],
      workSessions.map((w) => ({
        user: w.user.fullName,
        status: w.status,
        startedAt: fmtDate(w.startedAt),
        endedAt: fmtDate(w.endedAt),
        minutes: Math.round(w.totalSeconds / 60),
        paused: Math.round(w.pausedSeconds / 60),
      })),
    );

    // 25. Website CMS
    addSheet(
      'CMS_Content',
      NAVY,
      [
        { header: 'Section Key', key: 'key', width: 20 },
        { header: 'Title', key: 'title', width: 34 },
        { header: 'Updated By', key: 'updatedBy', width: 28 },
        { header: 'Updated At', key: 'updatedAt', width: 20 },
      ],
      cmsContent.map((c) => ({
        key: c.sectionKey,
        title: c.title,
        updatedBy: c.updatedBy,
        updatedAt: fmtDate(c.updatedAt),
      })),
    );

    // 26. Workspace Messages
    addSheet(
      'Workspace_Messages',
      '5A6678',
      [
        { header: 'Channel', key: 'channel', width: 24 },
        { header: 'Author', key: 'author', width: 24 },
        { header: 'Pinned', key: 'pinned', width: 10 },
        { header: 'Message', key: 'body', width: 56 },
        { header: 'Sent At', key: 'createdAt', width: 20 },
      ],
      workspaceMessages.map((m) => ({
        channel: m.channel,
        author: m.author.fullName,
        pinned: m.isPinned ? 'Yes' : 'No',
        body: m.body,
        createdAt: fmtDate(m.createdAt),
      })),
    );

    // 27. Certificates Registry
    addSheet(
      'Certificates',
      NAVY,
      [
        { header: 'Serial Number', key: 'serialNumber', width: 15 },
        { header: 'Certificate ID', key: 'certificateId', width: 20 },
        { header: 'Verification Code', key: 'verificationCode', width: 20 },
        { header: 'Recipient Name', key: 'recipientName', width: 30 },
        { header: 'Start Date', key: 'startDate', width: 14 },
        { header: 'End Date', key: 'endDate', width: 14 },
        { header: 'Generated Date', key: 'generatedDate', width: 16 },
        { header: 'Status', key: 'status', width: 12 },
      ],
      certificates.map((c) => ({
        serialNumber: c.serialNumber,
        certificateId: c.certificateId,
        verificationCode: c.verificationCode,
        recipientName: c.recipientName,
        startDate: c.startDate,
        endDate: c.endDate,
        generatedDate: c.generatedDate,
        status: c.status,
      })),
    );

    const targetPath = this.drive.getExcelDbPath();
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${Date.now()}.tmp`;

    await wb.xlsx.writeFile(tmpPath);

    let finalPath = targetPath;
    let warning: string | undefined;
    try {
      fs.renameSync(tmpPath, targetPath);
    } catch (err: any) {
      // On Windows, if a user currently has StandaloneRobotics_DB.xlsx open in Microsoft Excel,
      // rename throws EBUSY/EPERM. Save a timestamped copy so data is never lost!
      const fallback = targetPath.replace(
        '.xlsx',
        `_snapshot_${Date.now()}.xlsx`,
      );
      fs.renameSync(tmpPath, fallback);
      finalPath = fallback;
      warning =
        'Main workbook appears open in Excel; saved snapshot copy instead. Close Excel and click Sync to refresh the master file.';
      this.logger.warn(warning);
    }

    this.lastSyncedAt = now;
    return {
      filePath: finalPath,
      relativePath: path
        .relative(this.drive.getRootDir(), finalPath)
        .replace(/\\/g, '/'),
      syncedAt: now.toISOString(),
      sheetCount: wb.worksheets.length,
      warning,
    };
  }

  private styleHeaderRow(row: ExcelJS.Row, bgHex: string) {
    row.height = 24;
    row.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFF' }, size: 11, name: 'Calibri' };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
      cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      cell.border = {
        top: { style: 'thin', color: { argb: LINE } },
        bottom: { style: 'medium', color: { argb: AMBER } },
        left: { style: 'thin', color: { argb: LINE } },
        right: { style: 'thin', color: { argb: LINE } },
      };
    });
  }

  private styleDataRow(row: ExcelJS.Row, striped: boolean) {
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { size: 10, name: 'Calibri', color: { argb: '17233A' } };
      if (striped) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } };
      }
      cell.alignment = { vertical: 'middle', wrapText: false };
      cell.border = {
        bottom: { style: 'thin', color: { argb: LINE } },
        right: { style: 'thin', color: { argb: 'EDF1F7' } },
      };
    });
  }
}
