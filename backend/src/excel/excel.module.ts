import { Global, Module } from '@nestjs/common';
import { ExcelSyncService } from './excel-sync.service';

@Global()
@Module({
  providers: [ExcelSyncService],
  exports: [ExcelSyncService],
})
export class ExcelModule {}
