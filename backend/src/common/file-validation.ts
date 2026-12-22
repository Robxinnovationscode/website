import { BadRequestException } from '@nestjs/common';
import * as path from 'path';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.md',
  '.png', '.jpg', '.jpeg', '.webp', '.svg',
  '.zip', '.tar', '.gz',
  '.py', '.ts', '.tsx', '.js', '.jsx', '.json', '.yaml', '.yml', '.c', '.cpp', '.h', '.ino',
  '.step', '.stp', '.iges', '.igs', '.stl', '.obj', '.dxf', '.dwg', '.kicad_pcb', '.kicad_sch',
  '.mp4', '.webm',
]);

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.msi', '.ps1', '.vbs', '.scr', '.dll', '.com', '.sh',
]);

export function validateUploadedFile(file: Express.Multer.File) {
  if (!file || !file.originalname) {
    throw new BadRequestException('Invalid file upload.');
  }
  const ext = path.extname(file.originalname).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    throw new BadRequestException(`Executable file type (${ext}) is not permitted.`);
  }
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    throw new BadRequestException(`Unsupported file type (${ext}).`);
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new BadRequestException('File exceeds maximum 25 MB upload limit.');
  }
}
