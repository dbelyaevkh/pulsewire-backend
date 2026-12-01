import {
    createParamDecorator,
    type ExecutionContext,
    UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { VerifiedAccessTokenDto } from '../../access-token/dto/verified-access-token.dto.js';

export const CurrentAuth = createParamDecorator(
    (
        key: keyof VerifiedAccessTokenDto | undefined,
        context: ExecutionContext,
    ) => {
        const { auth } = context.switchToHttp().getRequest<Request>();

        if (!auth) {
            throw new UnauthorizedException('Unauthorized');
        }

        return key ? auth[key] : auth;
    },
);
