import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsIn, IsString } from 'class-validator';
import { CertificatesService } from './certificates.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, ROLES } from '../common/constants';

class GenerateCertDto {
  @IsString() recipientName: string;
  @IsString() startDate: string;
  @IsString() endDate: string;
}

class StatusDto {
  @IsIn(['ACTIVE', 'REVOKED'])
  status: 'ACTIVE' | 'REVOKED';
}

@Controller('certificates')
export class CertificatesController {
  constructor(private certs: CertificatesService) {}

  @Public()
  @Get('verify')
  verifyQuery(@Query('q') q: string) {
    return this.certs.verifyPublic(q);
  }

  @Public()
  @Get('verify/:id')
  verifyParam(@Param('id') id: string) {
    return this.certs.verifyPublic(id);
  }

  @Get()
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  listAll() {
    return this.certs.listAll();
  }

  @Post('generate')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  generate(@Body() dto: GenerateCertDto, @CurrentUser() user: AuthUser) {
    return this.certs.generate(dto, user);
  }

  @Patch(':id/status')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  setStatus(
    @Param('id') id: string,
    @Body() dto: StatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.certs.setStatus(id, dto.status, user);
  }
}
