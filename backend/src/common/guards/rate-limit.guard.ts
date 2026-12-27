import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

interface Bucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const path: string = req.route?.path || req.url || '';
    const ip: string = req.ip || req.socket?.remoteAddress || 'unknown';

    // Stricter limits on auth and public submission endpoints
    const isSensitive =
      path.includes('auth/login') ||
      path.includes('auth/forgot-password') ||
      path.includes('auth/google') ||
      path.includes('certificates/verify') ||
      path.includes('enquiries') ||
      path.includes('applications');

    const limit = isSensitive ? 30 : 240;
    const windowMs = 60_000;
    const key = `${ip}:${isSensitive ? 'strict' : 'std'}`;
    const now = Date.now();

    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > limit) {
      throw new HttpException(
        'Too many requests. Please wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Periodic cleanup to keep memory bounded
    if (this.buckets.size > 5000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
    }
    return true;
  }
}
