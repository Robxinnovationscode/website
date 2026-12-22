import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../drive/drive.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { sanitizeFolderName } from '../common/constants';

@Injectable()
export class WordExportService {
  constructor(
    private prisma: PrismaService,
    private drive: DriveService,
    private excel: ExcelSyncService,
  ) {}

  private cell(text: string, opts?: { bold?: boolean; bg?: string; color?: string; widthPct?: number }) {
    return new TableCell({
      width: opts?.widthPct
        ? { size: opts.widthPct, type: WidthType.PERCENTAGE }
        : undefined,
      shading: opts?.bg
        ? { type: ShadingType.CLEAR, fill: opts.bg }
        : undefined,
      margins: { top: 80, bottom: 80, left: 110, right: 110 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: 'D8E1EC' },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D8E1EC' },
        left: { style: BorderStyle.SINGLE, size: 4, color: 'D8E1EC' },
        right: { style: BorderStyle.SINGLE, size: 4, color: 'D8E1EC' },
      },
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text: text || '—',
              bold: Boolean(opts?.bold),
              color: opts?.color || '17233A',
              size: 19,
            }),
          ],
        }),
      ],
    });
  }

  private kvTable(pairs: Array<[string, string]>) {
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: pairs.map(
        ([k, v]) =>
          new TableRow({
            children: [
              this.cell(k, { bold: true, bg: 'F2F5F9', widthPct: 30 }),
              this.cell(v, { widthPct: 70 }),
            ],
          }),
      ),
    });
  }

  private async nextDocCode(): Promise<string> {
    const count = await this.prisma.document.count();
    return `SR-DOC-${String(count + 1).padStart(4, '0')}`;
  }

  async generateProjectReport(projectId: string, actorId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        manager: true,
        leader: true,
        createdBy: true,
        members: { include: { user: { include: { employeeProfile: true } } } },
        stages: { include: { owner: true }, orderBy: { stageOrder: 'asc' } },
        tasks: {
          include: {
            assignees: { include: { user: true } },
            submissions: { orderBy: { versionNumber: 'desc' }, take: 1 },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!project) throw new NotFoundException('Project not found.');

    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10);

    const doc = new DocxDocument({
      sections: [
        {
          properties: {},
          children: [
            new Paragraph({
              alignment: AlignmentType.LEFT,
              children: [
                new TextRun({
                  text: 'STANDALONE ROBOTICS PVT. LTD.',
                  bold: true,
                  color: '0B66B2',
                  size: 20,
                }),
              ],
            }),
            new Paragraph({
              heading: HeadingLevel.TITLE,
              children: [
                new TextRun({
                  text: `Project Report: ${project.title}`,
                  bold: true,
                  color: '0F2747',
                }),
              ],
            }),
            new Paragraph({
              spacing: { after: 200 },
              children: [
                new TextRun({
                  text: `Generated ${now.toISOString().replace('T', ' ').slice(0, 19)} UTC  |  Project Code: ${project.projectCode}  |  CIN U28299TN2026PTC197520`,
                  italics: true,
                  color: '5A6678',
                  size: 18,
                }),
              ],
            }),

            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 200, after: 120 },
              children: [new TextRun({ text: '1. Project Overview', color: '0F2747' })],
            }),
            this.kvTable([
              ['Project Code', project.projectCode],
              ['Category', project.category],
              ['Status / Priority', `${project.status} / ${project.priority}`],
              ['Visibility', project.visibility],
              ['Client', project.clientName || 'Internal'],
              ['Calculated Progress', `${project.progressPercent.toFixed(1)}% (weighted from tasks)`],
              ['Project Manager', project.manager?.fullName || 'Unassigned'],
              ['Project Leader', project.leader?.fullName || 'Unassigned'],
              ['Start / Target Date', `${project.startDate?.toISOString().slice(0, 10) || 'TBD'} → ${project.targetDate?.toISOString().slice(0, 10) || 'TBD'}`],
              ['Description', project.description || '—'],
              ['Objectives', project.objectives || '—'],
            ]),

            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 280, after: 120 },
              children: [new TextRun({ text: '2. Team Allocation', color: '0F2747' })],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    this.cell('Member', { bold: true, bg: '0F2747', color: 'FFFFFF' }),
                    this.cell('Designation', { bold: true, bg: '0F2747', color: 'FFFFFF' }),
                    this.cell('Project Role', { bold: true, bg: '0F2747', color: 'FFFFFF' }),
                    this.cell('Permissions', { bold: true, bg: '0F2747', color: 'FFFFFF' }),
                  ],
                }),
                ...project.members.map(
                  (m) =>
                    new TableRow({
                      children: [
                        this.cell(m.user.fullName),
                        this.cell(m.user.employeeProfile?.designation || m.user.accountType),
                        this.cell(m.projectRole),
                        this.cell(
                          [
                            m.canDelegate ? 'Delegate' : '',
                            m.canReview ? 'Review' : '',
                          ]
                            .filter(Boolean)
                            .join(', ') || 'Execute',
                        ),
                      ],
                    }),
                ),
              ],
            }),

            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 280, after: 120 },
              children: [new TextRun({ text: '3. Engineering Lifecycle Stages', color: '0F2747' })],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    this.cell('Phase', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 10 }),
                    this.cell('Stage Name', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 45 }),
                    this.cell('Status', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 20 }),
                    this.cell('Owner', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 25 }),
                  ],
                }),
                ...project.stages.map(
                  (s) =>
                    new TableRow({
                      children: [
                        this.cell(`0${s.stageOrder}`),
                        this.cell(s.name),
                        this.cell(s.status),
                        this.cell(s.owner?.fullName || 'Unassigned'),
                      ],
                    }),
                ),
              ],
            }),

            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 280, after: 120 },
              children: [new TextRun({ text: '4. Tasks & Latest Deliverables', color: '0F2747' })],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    this.cell('Task ID', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 15 }),
                    this.cell('Title', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 33 }),
                    this.cell('Assignee(s)', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 20 }),
                    this.cell('Status', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 18 }),
                    this.cell('Latest Sub.', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 14 }),
                  ],
                }),
                ...(project.tasks.length > 0
                  ? project.tasks.map(
                      (t) =>
                        new TableRow({
                          children: [
                            this.cell(t.taskCode),
                            this.cell(t.title),
                            this.cell(t.assignees.map((a) => a.user.fullName).join(', ')),
                            this.cell(t.status),
                            this.cell(
                              t.submissions[0]
                                ? `v${t.submissions[0].versionNumber} (${t.submissions[0].status})`
                                : 'None',
                            ),
                          ],
                        }),
                    )
                  : [
                      new TableRow({
                        children: [
                          this.cell('—'),
                          this.cell('No tasks recorded yet.'),
                          this.cell('—'),
                          this.cell('—'),
                          this.cell('—'),
                        ],
                      }),
                    ]),
              ],
            }),
          ],
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    this.drive.ensureProjectFolders(project.projectCode);
    const safeCode = sanitizeFolderName(project.projectCode);
    const fileName = `${safeCode}_Project_Report_${dateStamp}.docx`;
    const saved = this.drive.saveBuffer(
      `Projects/${safeCode}/Reports`,
      fileName,
      buffer,
    );

    const docRecord = await this.prisma.document.create({
      data: {
        docCode: await this.nextDocCode(),
        originalName: fileName,
        storedName: saved.storedName,
        storagePath: saved.storagePath,
        category: 'REPORT_WORD',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: saved.sizeBytes,
        accessScope: 'PROJECT_MEMBERS',
        projectId: project.id,
        uploadedById: actorId,
        description: `Generated Word project report for ${project.projectCode}`,
      },
    });

    this.excel.scheduleSync('word_project_report');
    return docRecord;
  }

  async generateCompanyExecutiveReport(actorId: string) {
    const [employees, projects, tasks, enquiries] = await Promise.all([
      this.prisma.employeeProfile.findMany({
        include: { user: true, department: true },
        orderBy: { employeeCode: 'asc' },
      }),
      this.prisma.project.findMany({
        include: { leader: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.task.findMany(),
      this.prisma.enquiry.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
    ]);

    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10);

    const doc = new DocxDocument({
      sections: [
        {
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: 'STANDALONE ROBOTICS PVT. LTD.',
                  bold: true,
                  color: '0B66B2',
                  size: 20,
                }),
              ],
            }),
            new Paragraph({
              heading: HeadingLevel.TITLE,
              children: [
                new TextRun({
                  text: 'Executive Operations Snapshot',
                  bold: true,
                  color: '0F2747',
                }),
              ],
            }),
            new Paragraph({
              spacing: { after: 200 },
              children: [
                new TextRun({
                  text: `Generated ${now.toISOString().replace('T', ' ').slice(0, 19)} UTC  |  Notification Hub: standalonerobotics@gmail.com`,
                  italics: true,
                  color: '5A6678',
                  size: 18,
                }),
              ],
            }),
            this.kvTable([
              ['Total Employees', String(employees.length)],
              ['Active Projects', String(projects.filter((p) => p.status === 'IN_PROGRESS').length)],
              ['Total Projects', String(projects.length)],
              ['Total Tasks', String(tasks.length)],
              ['Pending Review Tasks', String(tasks.filter((t) => t.status === 'SUBMITTED_FOR_REVIEW').length)],
              ['Completed/Approved Tasks', String(tasks.filter((t) => t.status === 'APPROVED' || t.status === 'COMPLETED').length)],
              ['Recent Enquiries', String(enquiries.length)],
            ]),

            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 280, after: 120 },
              children: [new TextRun({ text: 'Project Portfolio', color: '0F2747' })],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    this.cell('Code', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 18 }),
                    this.cell('Title', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 36 }),
                    this.cell('Leader', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 20 }),
                    this.cell('Status', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 14 }),
                    this.cell('Progress', { bold: true, bg: '0F2747', color: 'FFFFFF', widthPct: 12 }),
                  ],
                }),
                ...projects.map(
                  (p) =>
                    new TableRow({
                      children: [
                        this.cell(p.projectCode),
                        this.cell(p.title),
                        this.cell(p.leader?.fullName || '—'),
                        this.cell(p.status),
                        this.cell(`${p.progressPercent.toFixed(1)}%`),
                      ],
                    }),
                ),
              ],
            }),

            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 280, after: 120 },
              children: [new TextRun({ text: 'Team Directory', color: '0F2747' })],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    this.cell('Emp ID', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 16 }),
                    this.cell('Name', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 26 }),
                    this.cell('Designation', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 34 }),
                    this.cell('Department', { bold: true, bg: '0B66B2', color: 'FFFFFF', widthPct: 24 }),
                  ],
                }),
                ...employees.map(
                  (e) =>
                    new TableRow({
                      children: [
                        this.cell(e.employeeCode),
                        this.cell(e.user.fullName),
                        this.cell(e.designation),
                        this.cell(e.department?.name || '—'),
                      ],
                    }),
                ),
              ],
            }),
          ],
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    const fileName = `SR_Executive_Snapshot_${dateStamp}.docx`;
    const saved = this.drive.saveBuffer(
      'Company Documents/Reports',
      fileName,
      buffer,
    );

    const docRecord = await this.prisma.document.create({
      data: {
        docCode: await this.nextDocCode(),
        originalName: fileName,
        storedName: saved.storedName,
        storagePath: saved.storagePath,
        category: 'REPORT_WORD',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: saved.sizeBytes,
        accessScope: 'ADMIN_ONLY',
        uploadedById: actorId,
        description: 'Company executive snapshot generated in Word (.docx) format',
      },
    });

    this.excel.scheduleSync('word_company_report');
    return docRecord;
  }
}
