import { Controller, Get, Param, Patch, Post, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { NotificationsService } from './notifications.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, ROLES } from '../common/constants';

@Controller('notifications')
export class NotificationsController {
  constructor(private notifications: NotificationsService) {}

  @Get()
  listMine(@CurrentUser() user: AuthUser) {
    return this.notifications.listForUser(user.id);
  }

  @Sse('stream')
  stream(@CurrentUser() user: AuthUser): Observable<MessageEvent> {
    return this.notifications.streamForUser(user.id);
  }

  @Patch('read-all')
  readAll(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user.id);
  }

  @Patch(':id/read')
  readOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notifications.markRead(user.id, id);
  }

  @Get('email-logs')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  emailLogs() {
    return this.notifications.listEmailLogs();
  }

  @Post('send-daily-digest')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  sendDigest() {
    return this.notifications.sendDailyDigest();
  }

  @Post('retry-emails')
  @Roles(ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR)
  retryEmails() {
    return this.notifications.retryFailedEmails();
  }
}
