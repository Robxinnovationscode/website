import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Response } from 'express';
import * as fs from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../drive/drive.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { WordExportService } from '../word/word-export.service';
import { AuditService } from '../audit/audit.service';
import { validateUploadedFile } from '../common/file-validation';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  AuthUser,
  isAdminOrHr,
  isExecutive,
  ROLES,
  sanitizeFolderName,
} from '../common/constants';

@Controller('documents')
export class DocumentsController {
  constructor(
    private prisma: PrismaService,
    private drive: DriveService,
    private excel: ExcelSyncService,
    private audit: AuditService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('category') category?: string,
  ) {
    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (category) where.category = category;
    if (!isExecutive(user)) {
      where.OR = [
        { accessScope: 'INTERNAL' },
        { project: { members: { some: { userId: user.id } } } },
        { uploadedById: user.id },
      ];
    }
    return this.prisma.document.findMany({
      where,
      include: {
        project: { select: { id: true, projectCode: true, title: true } },
        task: { select: { id: true, taskCode: true, title: true } },
        uploadedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body()
    body: {
      category?: string;
      projectId?: string;
      description?: string;
      accessScope?: string;
    },
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('File is required.');
    validateUploadedFile(file);
    const category = body.category || (body.projectId ? 'PROJECT' : 'COMPANY');

    let folderRel = 'Company Documents/Reports';
    if (body.projectId) {
      const project = await this.prisma.project.findUnique({
        where: { id: body.projectId },
        include: { members: true },
      });
      if (!project) throw new NotFoundException('Project not found.');
      if (!isExecutive(user) && !project.members.some((m) => m.userId === user.id)) {
        throw new ForbiddenException('Not authorized to upload to this project.');
      }
      this.drive.ensureProjectFolders(project.projectCode);
      folderRel = `Projects/${sanitizeFolderName(project.projectCode)}/Documents`;
    } else if (category === 'EMPLOYEE' && user.employeeCode) {
      this.drive.ensureEmployeeFolder(user.employeeCode);
      folderRel = `Employees/${sanitizeFolderName(user.employeeCode)}/Documents`;
    } else if (category === 'COMPANY') {
      folderRel = 'Company Documents/Policies';
    }

    const saved = this.drive.saveBuffer(
      folderRel,
      file.originalname,
      file.buffer,
      String(Date.now()).slice(-6),
    );
    const count = await this.prisma.document.count();
    const docCode = `SR-DOC-${String(count + 1).padStart(4, '0')}`;

    const record = await this.prisma.document.create({
      data: {
        docCode,
        originalName: file.originalname,
        storedName: saved.storedName,
        storagePath: saved.storagePath,
        category,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: saved.sizeBytes,
        accessScope: body.accessScope || (body.projectId ? 'PROJECT_MEMBERS' : 'INTERNAL'),
        projectId: body.projectId || null,
        uploadedById: user.id,
        description: body.description || '',
      },
    });

    await this.audit.logActivity({
      projectId: body.projectId || undefined,
      actorId: user.id,
      entityType: 'DOCUMENT',
      entityId: record.id,
      action: 'DOCUMENT_UPLOADED',
      description: `${user.fullName} uploaded ${record.originalName} to drive/${record.storagePath}`,
    });
    this.excel.scheduleSync('document_uploaded');
    return record;
  }

  @Get(':id/download')
  async download(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const doc = await this.prisma.document.findUnique({
      where: { id },
      include: { project: { include: { members: true } } },
    });
    if (!doc) throw new NotFoundException('Document not found.');

    const allowed =
      isExecutive(user) ||
      doc.uploadedById === user.id ||
      (doc.accessScope === 'INTERNAL' && user.accountType !== 'CLIENT') ||
      (doc.accessScope === 'PROJECT_MEMBERS' &&
        doc.project?.members.some((m) => m.userId === user.id)) ||
      (doc.accessScope === 'ADMIN_ONLY' && isAdminOrHr(user));

    if (!allowed) {
      throw new ForbiddenException('You do not have permission to download this file.');
    }

    const fullPath = this.drive.resolveSafe(doc.storagePath);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException('File missing from Drive storage.');
    }
    res.download(fullPath, doc.originalName);
  }
}

@Controller('exports')
export class ExportsController {
  constructor(
    private excel: ExcelSyncService,
    private word: WordExportService,
    private drive: DriveService,
    private prisma: PrismaService,
  ) {}

  @Post('sync-excel')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  syncExcel() {
    return this.excel.syncNow('manual_ui_sync');
  }

  @Get('excel-status')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  excelStatus() {
    const p = this.drive.getExcelDbPath();
    const exists = fs.existsSync(p);
    const stat = exists ? fs.statSync(p) : null;
    return {
      exists,
      path: 'drive/Database/StandaloneRobotics_DB.xlsx',
      sizeBytes: stat?.size || 0,
      lastSyncedAt: this.excel.getLastSyncedAt() || stat?.mtime.toISOString() || null,
      googleDriveFolderId: this.drive.getGoogleDriveFolderId(),
      googleDriveUrl: this.drive.getGoogleDriveUrl(),
    };
  }

  @Get('workbook')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  async downloadWorkbook(@Res() res: Response) {
    const result = await this.excel.syncNow('download');
    res.download(result.filePath, 'StandaloneRobotics_DB.xlsx');
  }

  @Post('project-report/:projectId')
  async projectWordReport(
    @Param('projectId') projectId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { members: true },
    });
    if (!project) throw new NotFoundException('Project not found.');
    if (!isExecutive(user) && !project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Not authorized for this project report.');
    }
    return this.word.generateProjectReport(projectId, user.id);
  }

  @Post('company-report')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  companyWordReport(@CurrentUser() user: AuthUser) {
    return this.word.generateCompanyExecutiveReport(user.id);
  }

  @Get('drive-tree')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  driveTree() {
    return {
      root: 'drive',
      googleDriveFolderId: this.drive.getGoogleDriveFolderId(),
      googleDriveUrl: this.drive.getGoogleDriveUrl(),
      tree: this.drive.listTree('', 5),
    };
  }
}
