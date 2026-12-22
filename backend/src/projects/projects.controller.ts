import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';
import { ProjectsService } from './projects.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, ROLES } from '../common/constants';

class CreateProjectDto {
  @IsString() title: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() objectives?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() visibility?: string;
  @IsOptional() @IsString() clientName?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() targetDate?: string;
  @IsOptional() @IsString() managerId?: string;
  @IsOptional() @IsString() leaderId?: string;
  @IsOptional() @IsArray() memberIds?: string[];
}

class UpdateProjectDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() objectives?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() visibility?: string;
  @IsOptional() @IsString() clientName?: string;
  @IsOptional() leaderId?: string | null;
  @IsOptional() managerId?: string | null;
  @IsOptional() targetDate?: string | null;
}

class MemberDto {
  @IsString() userId: string;
  @IsOptional() @IsString() projectRole?: string;
  @IsOptional() @IsBoolean() canDelegate?: boolean;
  @IsOptional() @IsBoolean() canReview?: boolean;
}

class UpdateStageDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() ownerId?: string | null;
  @IsOptional() targetDate?: string | null;
}

@Controller('projects')
export class ProjectsController {
  constructor(private projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.projects.listProjects(user);
  }

  @Get(':id')
  getOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.projects.getProject(id, user);
  }

  @Post()
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO)
  create(@Body() dto: CreateProjectDto, @CurrentUser() user: AuthUser) {
    return this.projects.createProject(dto, user);
  }

  @Patch(':id')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projects.updateProject(id, dto, user);
  }

  @Post(':id/members')
  addMember(
    @Param('id') id: string,
    @Body() dto: MemberDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projects.addOrUpdateMember(id, dto, user);
  }

  @Delete(':id/members/:userId')
  removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projects.removeMember(id, userId, user);
  }

  @Patch(':id/stages/:stageId')
  updateStage(
    @Param('id') id: string,
    @Param('stageId') stageId: string,
    @Body() dto: UpdateStageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projects.updateStage(id, stageId, dto, user);
  }
}
