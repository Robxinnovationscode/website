import { Global, Module } from '@nestjs/common';
import { WordExportService } from './word-export.service';

@Global()
@Module({
  providers: [WordExportService],
  exports: [WordExportService],
})
export class WordModule {}
