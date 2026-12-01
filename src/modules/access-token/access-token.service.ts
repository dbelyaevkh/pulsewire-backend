import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JsonWebTokenError } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { VerifiedAccessTokenDto } from './dto/verified-access-token.dto.js';

@Injectable()
export class AccessTokenService {
    constructor(
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) {}

    signAsync(userId: string): Promise<string> {
        return this.jwtService.signAsync({ sub: userId });
    }

    verify(accessToken: string): VerifiedAccessTokenDto {
        const issuer = this.configService.getOrThrow('JWT_ACCESS_ISSUER');
        const audience = this.configService.getOrThrow('JWT_ACCESS_AUDIENCE');

        let payload: unknown;

        try {
            payload = this.jwtService.verify(accessToken, {
                algorithms: ['HS256'],
                issuer,
                audience,
                ignoreExpiration: false,
            });
        } catch (error: unknown) {
            if (error instanceof JsonWebTokenError) {
                throw new UnauthorizedException('Invalid access token');
            }
            throw error;
        }

        if (
            typeof payload !== 'object' ||
            payload === null ||
            Array.isArray(payload)
        ) {
            throw new UnauthorizedException('Invalid access token');
        }

        if (
            !('sub' in payload) ||
            typeof payload.sub !== 'string' ||
            !isUUID(payload.sub)
        ) {
            throw new UnauthorizedException('Invalid access token');
        }

        if (
            !('exp' in payload) ||
            typeof payload.exp !== 'number' ||
            !Number.isSafeInteger(payload.exp) ||
            payload.exp <= 0
        ) {
            throw new UnauthorizedException('Invalid access token');
        }

        if (
            !('iat' in payload) ||
            typeof payload.iat !== 'number' ||
            !Number.isSafeInteger(payload.iat) ||
            payload.iat <= 0
        ) {
            throw new UnauthorizedException('Invalid access token');
        }

        if (payload.iat >= payload.exp) {
            throw new UnauthorizedException('Invalid access token');
        }

        return VerifiedAccessTokenDto.from(
            payload.sub,
            new Date(payload.exp * 1000),
        );
    }
}
