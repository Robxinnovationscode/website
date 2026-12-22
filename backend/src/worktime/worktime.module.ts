import { Module } from '@nestjs/common';
import { WorktimeController } from './worktime.controller';

@Module({
  controllers: [WorktimeController],
})
export class WorktimeModule {}
