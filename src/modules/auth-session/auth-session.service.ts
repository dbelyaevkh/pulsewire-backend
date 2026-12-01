import { Injectable, UnauthorizedException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuthSession } from './entities/auth-session.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { createHash, randomBytes } from 'node:crypto';
import { RotationResultDto } from './dto/rotation-result.dto.js';

const AUTH_SESSION_TTL_DAYS = 30;
const REFRESH_TOKEN_TTL_DAYS = 7;

@Injectable()
export class AuthSessionService {
    constructor(private readonly dataSource: DataSource) {}

    generateRefreshToken(userId: string): Promise<string> {
        return this.dataSource.transaction(
            async (manager: EntityManager): Promise<string> => {
                const authRepository = manager.getRepository(AuthSession);
                const tokenRepository = manager.getRepository(RefreshToken);

                const now = new Date();
                const sessionExpiresAt = new Date(now.getTime());
                const refreshTokenExpiresAt = new Date(now.getTime());

                sessionExpiresAt.setUTCDate(
                    sessionExpiresAt.getUTCDate() + AUTH_SESSION_TTL_DAYS,
                );

                const authSession: AuthSession = authRepository.create({
                    userId: userId,
                    expiresAt: sessionExpiresAt,
                });

                const savedAuthSession: AuthSession =
                    await authRepository.save(authSession);

                const token = this.generate();
                const digest = this.digest(token);

                refreshTokenExpiresAt.setUTCDate(
                    refreshTokenExpiresAt.getUTCDate() + REFRESH_TOKEN_TTL_DAYS,
                );
                const tokenExpiresAt = new Date(
                    Math.min(
                        sessionExpiresAt.getTime(),
                        refreshTokenExpiresAt.getTime(),
                    ),
                );
                const refreshToken: RefreshToken = tokenRepository.create({
                    authSessionId: savedAuthSession.id,
                    tokenHash: digest,
                    expiresAt: tokenExpiresAt,
                });

                await tokenRepository.save(refreshToken);

                return token;
            },
        );
    }

    async refreshToken(
        refreshToken: string,
        signAccessToken: (userId: string) => Promise<string>,
    ): Promise<RotationResultDto> {
        const digest = this.digest(refreshToken);

        type RotationResult =
            | {
                  status: 'rotated';
                  refreshToken: string;
                  accessToken: string;
              }
            | { status: 'reused' }
            | { status: 'rejected' };

        const rotationResult = await this.dataSource.transaction(
            async (manager: EntityManager): Promise<RotationResult> => {
                const authRepository = manager.getRepository(AuthSession);
                const tokenRepository = manager.getRepository(RefreshToken);

                const initialToken: RefreshToken | null =
                    await tokenRepository.findOne({
                        where: { tokenHash: digest },
                    });

                if (initialToken === null) {
                    return { status: 'rejected' };
                }

                const authSession: AuthSession | null =
                    await authRepository.findOne({
                        where: { id: initialToken.authSessionId },
                        lock: { mode: 'pessimistic_write' },
                    });

                if (authSession === null) {
                    return { status: 'rejected' };
                }

                const tokenRecord: RefreshToken | null =
                    await tokenRepository.findOne({
                        where: { tokenHash: digest },
                    });

                if (
                    tokenRecord === null ||
                    tokenRecord.authSessionId !== authSession.id
                ) {
                    return { status: 'rejected' };
                }

                const now = new Date();

                if (
                    authSession.revokedAt !== null ||
                    authSession.expiresAt.getTime() <= now.getTime()
                ) {
                    return { status: 'rejected' };
                }

                if (tokenRecord.consumedAt !== null) {
                    authSession.revokedAt = now;
                    await authRepository.save(authSession);

                    return { status: 'reused' };
                }

                if (tokenRecord.expiresAt.getTime() <= now.getTime()) {
                    return { status: 'rejected' };
                }

                const newRefreshToken = this.generate();
                const newDigest = this.digest(newRefreshToken);

                const refreshExpiresAt = new Date(now);
                refreshExpiresAt.setUTCDate(
                    refreshExpiresAt.getUTCDate() + REFRESH_TOKEN_TTL_DAYS,
                );

                const tokenExpiresAt = new Date(
                    Math.min(
                        authSession.expiresAt.getTime(),
                        refreshExpiresAt.getTime(),
                    ),
                );

                tokenRecord.consumedAt = now;
                await tokenRepository.save(tokenRecord);

                const newTokenRecord = tokenRepository.create({
                    authSessionId: authSession.id,
                    expiresAt: tokenExpiresAt,
                    tokenHash: newDigest,
                    consumedAt: null,
                });

                await tokenRepository.save(newTokenRecord);

                const accessToken = await signAccessToken(authSession.userId);

                return {
                    status: 'rotated',
                    refreshToken: newRefreshToken,
                    accessToken,
                };
            },
        );

        if (rotationResult.status != 'rotated') {
            throw new UnauthorizedException('Invalid refresh token');
        }

        return RotationResultDto.from(
            rotationResult.refreshToken,
            rotationResult.accessToken,
        );
    }

    async revokeSessionByRefreshToken(refreshToken: string): Promise<void> {
        const digest = this.digest(refreshToken);
        type RevokeResult = { status: 'revoked' } | { status: 'rejected' };

        const revokeResult = await this.dataSource.transaction(
            async (manager: EntityManager): Promise<RevokeResult> => {
                const authRepository = manager.getRepository(AuthSession);
                const tokenRepository = manager.getRepository(RefreshToken);

                const initialToken: RefreshToken | null =
                    await tokenRepository.findOne({
                        where: { tokenHash: digest },
                    });

                if (initialToken === null) {
                    return { status: 'rejected' };
                }

                const authSession: AuthSession | null =
                    await authRepository.findOne({
                        where: { id: initialToken.authSessionId },
                        lock: { mode: 'pessimistic_write' },
                    });

                if (authSession === null) {
                    return { status: 'rejected' };
                }

                if (authSession.revokedAt === null) {
                    authSession.revokedAt = new Date();
                    await authRepository.save(authSession);
                }

                return { status: 'revoked' };
            },
        );

        if (revokeResult.status === 'rejected') {
            throw new UnauthorizedException('Invalid refresh token');
        }
    }

    private generate(): string {
        return randomBytes(32).toString('base64url');
    }

    private digest(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }
}
