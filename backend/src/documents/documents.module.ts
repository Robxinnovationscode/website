import { Module } from '@nestjs/common';
import { DocumentsController, ExportsController } from './documents.controller';

@Module({
  controllers: [DocumentsController, ExportsController],
})
export class DocumentsModule {}
