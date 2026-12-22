import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { EmployeesService } from './employees.service';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, ROLES } from '../common/constants';

class CreateEmployeeDto {
  @IsString() fullName: string;
  @IsEmail() email: string;
  @IsString() designation: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() roleName?: string;
  @IsOptional() @IsString() tempPassword?: string;
  @IsOptional() @IsString() reportingManagerId?: string;
}

class UpdateEmployeeDto {
  @IsOptional() @IsString() fullName?: string;
  @IsOptional() @IsString() designation?: string;
  @IsOptional() departmentId?: string | null;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() accountStatus?: string;
  @IsOptional() @IsString() roleName?: string;
}

@Controller()
export class EmployeesController {
  constructor(private employees: EmployeesService) {}

  @Get('employees')
  @Roles(
    ROLES.CEO,
    ROLES.CTO,
    ROLES.COO,
    ROLES.HR,
    ROLES.PROJECT_MANAGER,
    ROLES.PROJECT_LEADER,
    ROLES.EMPLOYEE,
    ROLES.MENTOR,
  )
  list() {
    return this.employees.listEmployees();
  }

  @Get('departments')
  departments() {
    return this.employees.listDepartments();
  }

  @Post('employees')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  create(@Body() dto: CreateEmployeeDto, @CurrentUser() user: AuthUser) {
    return this.employees.createEmployee(dto, user);
  }

  @Patch('employees/:id')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.employees.updateEmployee(id, dto, user);
  }
}
