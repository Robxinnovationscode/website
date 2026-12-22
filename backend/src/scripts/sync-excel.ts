import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { WordExportService } from '../word/word-export.service';
import { PrismaService } from '../prisma/prisma.service';

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  const excel = app.get(ExcelSyncService);
  const word = app.get(WordExportService);
  const prisma = app.get(PrismaService);

  const res = await excel.syncNow('initial_seed');
  console.log(`Excel DB created: ${res.filePath} (${res.sheetCount} sheets)`);

  // Also generate initial executive snapshot Word document (.docx) if none exist
  const existingDoc = await prisma.document.findFirst({
    where: { category: 'REPORT_WORD' },
  });
  if (!existingDoc) {
    const ceo = await prisma.user.findUnique({
      where: { email: 'jayvikram@standalonerobotics.in' },
    });
    if (ceo) {
      const execDoc = await word.generateCompanyExecutiveReport(ceo.id);
      console.log(`Word Executive Snapshot created: drive/${execDoc.storagePath}`);
      const firstProject = await prisma.project.findFirst();
      if (firstProject) {
        const projDoc = await word.generateProjectReport(firstProject.id, ceo.id);
        console.log(`Word Project Report created: drive/${projDoc.storagePath}`);
      }
      await excel.syncNow('after_initial_word_docs');
    }
  }

  await app.close();
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
