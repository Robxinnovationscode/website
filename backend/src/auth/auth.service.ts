import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExcelSyncService } from '../excel/excel-sync.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ROLES } from '../common/constants';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private audit: AuditService,
    private excel: ExcelSyncService,
    private notifications: NotificationsService,
  ) {}

  resolvePortalRedirect(roles: string[]): string {
    if (roles.some((r) => [ROLES.CEO, ROLES.CTO, ROLES.COO, ROLES.HR].includes(r as any))) {
      return '/admin';
    }
    if (roles.includes(ROLES.MENTOR)) return '/mentor';
    if (roles.includes(ROLES.INTERN)) return '/intern';
    if (roles.includes(ROLES.CLIENT)) return '/client';
    if (roles.includes(ROLES.APPLICANT)) return '/careers/application-status';
    return '/employee';
  }

  async login(email: string, password: string, ipAddress = '') {
    const normalized = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalized },
      include: {
        userRoles: { include: { role: true } },
        employeeProfile: { include: { department: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (user.accountStatus !== 'ACTIVE') {
      throw new UnauthorizedException('This account is not active. Please contact HR/CEO.');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      await this.audit.logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: 'AUTH_LOGIN_FAILED',
        targetType: 'USER',
        targetId: user.id,
        ipAddress,
      });
      throw new UnauthorizedException('Invalid email or password.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const roles = user.userRoles.map((ur) => ur.role.name);
    const token = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      roles,
    });

    await this.audit.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'AUTH_LOGIN_SUCCESS',
      targetType: 'USER',
      targetId: user.id,
      metadata: { roles },
      ipAddress,
    });
    this.excel.scheduleSync('login');

    return {
      accessToken: token,
      redirectTo: this.resolvePortalRedirect(roles),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        accountType: user.accountType,
        roles,
        employeeCode: user.employeeProfile?.employeeCode || null,
        designation: user.employeeProfile?.designation || null,
        department: user.employeeProfile?.department?.name || null,
      },
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: { include: { role: true } },
        employeeProfile: { include: { department: true } },
      },
    });
    if (!user) throw new UnauthorizedException('User not found.');
    const roles = user.userRoles.map((ur) => ur.role.name);
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      accountType: user.accountType,
      accountStatus: user.accountStatus,
      roles,
      redirectTo: this.resolvePortalRedirect(roles),
      employeeCode: user.employeeProfile?.employeeCode || null,
      designation: user.employeeProfile?.designation || null,
      department: user.employeeProfile?.department?.name || null,
      phone: user.employeeProfile?.phone || '',
      lastLoginAt: user.lastLoginAt,
    };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found.');
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new BadRequestException('Current password is incorrect.');

    const hash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hash },
    });
    await this.audit.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_CHANGED',
      targetType: 'USER',
      targetId: user.id,
    });
    return { ok: true, message: 'Password updated successfully.' };
  }

  async forgotPassword(email: string) {
    const normalized = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalized } });
    // Always return generic confirmation to prevent account enumeration
    if (user && user.accountStatus === 'ACTIVE') {
      const resetToken = await this.jwt.signAsync(
        { sub: user.id, purpose: 'password_reset' },
        { expiresIn: '30m' },
      );
      const portalBase = this.config.get<string>('PUBLIC_PORTAL_URL') || 'http://localhost:5173';
      await this.notifications.sendOrLogEmail({
        eventType: 'PASSWORD_RESET',
        recipient: user.email,
        subject: '[Standalone Robotics] Password Reset Request',
        body: `Hello ${user.fullName},\n\nUse the following reset token (valid for 30 minutes) at ${portalBase}/login?resetToken=${resetToken}\n\nToken: ${resetToken}`,
      });
      await this.audit.logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: 'AUTH_PASSWORD_RESET_REQUESTED',
        targetType: 'USER',
        targetId: user.id,
      });
    }
    return {
      ok: true,
      message: 'If an active account matches that email, a reset link has been sent.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    let payload: { sub: string; purpose?: string };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new BadRequestException('Invalid or expired password reset token.');
    }
    if (payload.purpose !== 'password_reset') {
      throw new BadRequestException('Invalid reset token.');
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: payload.sub },
      data: { passwordHash: hash },
    });
    await this.audit.logAudit({
      actorId: payload.sub,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      targetType: 'USER',
      targetId: payload.sub,
    });
    return { ok: true, message: 'Password has been reset. You may now sign in.' };
  }

  async loginWithGoogle(idToken: string, ipAddress = '') {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!res.ok) {
      throw new UnauthorizedException('Invalid Google ID token.');
    }
    const info: any = await res.json();
    const expectedAud = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (expectedAud && info.aud !== expectedAud) {
      throw new UnauthorizedException('Google token audience mismatch.');
    }
    if (!info.email || info.email_verified !== 'true') {
      throw new UnauthorizedException('Verified Google email is required.');
    }

    const email = String(info.email).trim().toLowerCase();
    let user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        userRoles: { include: { role: true } },
        employeeProfile: { include: { department: true } },
      },
    });

    // External applicants who sign in with Google receive an APPLICANT account only
    if (!user) {
      const applicantRole = await this.prisma.role.findUnique({
        where: { name: ROLES.APPLICANT },
      });
      if (!applicantRole) {
        throw new BadRequestException('Applicant role is not configured.');
      }
      user = await this.prisma.user.create({
        data: {
          email,
          fullName: info.name || email.split('@')[0],
          passwordHash: await bcrypt.hash(`google_${Date.now()}_${Math.random()}`, 10),
          accountType: 'APPLICANT',
          accountStatus: 'ACTIVE',
          emailVerified: true,
          userRoles: { create: { roleId: applicantRole.id } },
        },
        include: {
          userRoles: { include: { role: true } },
          employeeProfile: { include: { department: true } },
        },
      });
      this.excel.scheduleSync('google_applicant_created');
    }

    if (user.accountStatus !== 'ACTIVE') {
      throw new UnauthorizedException('This account is not active.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const roles = user.userRoles.map((ur) => ur.role.name);
    const token = await this.jwt.signAsync({ sub: user.id, email: user.email, roles });

    await this.audit.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'AUTH_GOOGLE_LOGIN',
      targetType: 'USER',
      targetId: user.id,
      ipAddress,
    });

    return {
      accessToken: token,
      redirectTo: this.resolvePortalRedirect(roles),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        accountType: user.accountType,
        roles,
        employeeCode: user.employeeProfile?.employeeCode || null,
        designation: user.employeeProfile?.designation || null,
        department: user.employeeProfile?.department?.name || null,
      },
    };
  }
}
