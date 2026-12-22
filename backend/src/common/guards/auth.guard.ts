import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthUser } from '../constants';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private jwtService: JwtService,
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (request.query && typeof request.query.token === 'string') {
      token = request.query.token;
    }

    if (!token) {
      throw new UnauthorizedException('Authentication token required.');
    }

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token);
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          userRoles: { include: { role: true } },
          employeeProfile: true,
        },
      });

      if (!user || user.accountStatus !== 'ACTIVE') {
        throw new UnauthorizedException('Account is inactive or not found.');
      }

      const authUser: AuthUser = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        accountType: user.accountType,
        roles: user.userRoles.map((ur) => ur.role.name),
        employeeCode: user.employeeProfile?.employeeCode,
        designation: user.employeeProfile?.designation,
      };
      request.user = authUser;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired session token.');
    }
  }
}
