import {
    Injectable,
    UnauthorizedException,
    type CanActivate,
    type ExecutionContext,
} from '@nestjs/common';
import { AccessTokenService } from '../../access-token/access-token.service.js';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_API_KEY } from '../decorators/public.decorator.js';
import { type Request } from 'express';
import { VerifiedAccessTokenDto } from '../../access-token/dto/verified-access-token.dto.js';

@Injectable()
export class AuthGuard implements CanActivate {
    constructor(
        private readonly accessTokenService: AccessTokenService,
        private readonly reflector: Reflector,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const isPublicApi = this.reflector.getAllAndOverride<boolean>(
            IS_PUBLIC_API_KEY,
            [context.getHandler(), context.getClass()],
        );

        if (isPublicApi) {
            return true;
        }

        const contextType = context.getType();

        if (contextType === 'ws') {
            return true;
        }

        const request = context.switchToHttp().getRequest<Request>();

        const authorization: string | undefined = request.headers.authorization;

        const match = /^Bearer ([^\s]+)$/i.exec(authorization ?? '');

        if (!match) {
            throw new UnauthorizedException('Invalid access token');
        }

        const accessToken = match[1];

        const verifiedAccessToken: VerifiedAccessTokenDto =
            this.accessTokenService.verify(accessToken);

        request.auth = verifiedAccessToken;

        return true;
    }
}
