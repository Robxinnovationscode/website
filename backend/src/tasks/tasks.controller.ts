import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { IsArray, IsIn, IsNumber, IsOptional, IsString } from 'class-validator';
import { TasksService } from './tasks.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser } from '../common/constants';

class CreateTaskDto {
  @IsString() projectId: string;
  @IsOptional() @IsString() stageId?: string;
  @IsOptional() @IsString() parentTaskId?: string;
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsNumber() weight?: number;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() deadline?: string;
  @IsOptional() @IsString() reviewerId?: string;
  @IsArray() assigneeIds: string[];
}

class UpdateTaskDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() deadline?: string | null;
  @IsOptional() @IsNumber() weight?: number;
}

class CommentDto {
  @IsString() body: string;
  @IsOptional() @IsString() linkUrl?: string;
}

class ReviewDto {
  @IsIn(['APPROVED', 'REVISION_REQUIRED'])
  decision: 'APPROVED' | 'REVISION_REQUIRED';

  @IsOptional() @IsString() feedback?: string;
}

@Controller('tasks')
export class TasksController {
  constructor(private tasks: TasksService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('mine') mine?: string,
    @Query('status') status?: string,
  ) {
    return this.tasks.listTasks(user, {
      projectId,
      mine: mine === 'true',
      status,
    });
  }

  @Get(':id')
  getOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tasks.getTask(id, user);
  }

  @Post()
  create(@Body() dto: CreateTaskDto, @CurrentUser() user: AuthUser) {
    return this.tasks.createTask(dto, user);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasks.updateTask(id, dto, user);
  }

  @Post(':id/comments')
  comment(
    @Param('id') id: string,
    @Body() dto: CommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasks.addComment(id, dto.body, dto.linkUrl, user);
  }

  @Post(':id/submissions')
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  submit(
    @Param('id') id: string,
    @Body()
    body: {
      notes?: string;
      githubUrl?: string;
      demoUrl?: string;
      driveLink?: string;
    },
    @UploadedFiles() files: Array<Express.Multer.File>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasks.submitWork(id, body, files || [], user);
  }

  @Post(':id/submissions/:subId/review')
  review(
    @Param('id') id: string,
    @Param('subId') subId: string,
    @Body() dto: ReviewDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasks.reviewSubmission(
      id,
      subId,
      dto.decision,
      dto.feedback || '',
      user,
    );
  }
}
