import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ErrorCode } from '@shared/constants/api-codes';
import { SITE_SUPPORT_ROLES } from '@shared/constants/site-roles';
import { V1ApiException } from '@shared/exceptions/v1-api.exception';
import { RequestWithUser } from '@shared/types/request-with-user.interface';

@Injectable()
export class SiteSupportV1Guard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<RequestWithUser>();

    if (!user || !SITE_SUPPORT_ROLES.includes(user.role)) {
      throw new V1ApiException(
        HttpStatus.FORBIDDEN,
        'Forbidden: Support access required',
        ErrorCode.FORBIDDEN,
      );
    }

    return true;
  }
}
