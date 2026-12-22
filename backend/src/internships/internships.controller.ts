import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { IsArray, IsNumber, IsOptional, IsString } from 'class-validator';
import { InternshipsService } from './internships.service';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, ROLES } from '../common/constants';

class CreateBatchDto {
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() positions?: string;
  @IsOptional() @IsNumber() capacity?: number;
  @IsString() startDate: string;
  @IsString() endDate: string;
}

class CreateTeamDto {
  @IsString() batchId: string;
  @IsString() name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsArray() mentorIds?: string[];
  @IsOptional() @IsString() projectTitle?: string;
}

class InviteDto {
  @IsOptional() @IsNumber() maxUses?: number;
  @IsOptional() @IsNumber() expiresInDays?: number;
}

class JoinCodeDto {
  @IsString() code: string;
}

class CompletionDto {
  @IsOptional() @IsString() completionStatus?: string;
  @IsOptional() @IsString() certificateStatus?: string;
  @IsOptional() @IsString() mentorAssessment?: string;
}

@Controller('internships')
export class InternshipsController {
  constructor(private internships: InternshipsService) {}

  @Get('batches')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR, ROLES.MENTOR)
  listBatches() {
    return this.internships.listBatches();
  }

  @Post('batches')
  @Roles(ROLES.CEO, ROLES.HR)
  createBatch(@Body() dto: CreateBatchDto, @CurrentUser() user: AuthUser) {
    return this.internships.createBatch(dto, user);
  }

  @Post('teams')
  @Roles(ROLES.CEO, ROLES.HR)
  createTeam(@Body() dto: CreateTeamDto, @CurrentUser() user: AuthUser) {
    return this.internships.createTeam(dto, user);
  }

  @Post('teams/:teamId/invites')
  @Roles(ROLES.CEO, ROLES.HR, ROLES.MENTOR)
  createInvite(
    @Param('teamId') teamId: string,
    @Body() dto: InviteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.internships.generateInvite(teamId, dto, user);
  }

  @Post('join-team')
  joinTeam(@Body() dto: JoinCodeDto, @CurrentUser() user: AuthUser) {
    return this.internships.joinTeamByCode(dto.code, user);
  }

  @Get('intern-dashboard')
  internDashboard(@CurrentUser() user: AuthUser) {
    return this.internships.getInternDashboard(user);
  }

  @Get('mentor-dashboard')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR, ROLES.MENTOR)
  mentorDashboard(@CurrentUser() user: AuthUser) {
    return this.internships.getMentorDashboard(user);
  }

  @Patch('members/:memberId/completion')
  @Roles(ROLES.CEO, ROLES.HR, ROLES.MENTOR)
  updateCompletion(
    @Param('memberId') memberId: string,
    @Body() dto: CompletionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.internships.updateInternCompletion(memberId, dto, user);
  }
}
