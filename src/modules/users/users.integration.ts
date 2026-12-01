import { describe, it, expect } from 'vitest';
import { type INestApplication } from '@nestjs/common';
import { createTestApp } from '../../../test/integration/helpers/create-test-app.js';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { User } from './entities/user.entity.js';
import { AuthSession } from '../auth-session/entities/auth-session.entity.js';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';

describe('Users integration', () => {
    let app: INestApplication;

    beforeAll(async () => {
        app = await createTestApp();

        await app.init();
    });

    afterAll(async () => {
        await app?.close();
    });

    describe('GET /me', async () => {
        it('returns logged in user', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResult = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResult.status).toBe(201);

                userId = registerResult.body.data.id;

                const loginResult = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });

                expect(loginResult.status).toBe(200);

                const accessToken = loginResult.body.data.accessToken;

                const meResult = await request(app.getHttpServer())
                    .get('/users/me')
                    .set('Authorization', `Bearer ${accessToken}`)
                    .send();

                expect(meResult.status).toBe(200);
                expect(meResult.body.data.id).toBe(registerResult.body.data.id);
                expect(meResult.body.data.email).toBe(email);
                expect(meResult.body.data.createdAt).toBe(
                    registerResult.body.data.createdAt,
                );
                expect(meResult.body.data).not.toHaveProperty('passwordHash');
                expect(meResult.body.data).not.toHaveProperty('password');
            } finally {
                if (userId) {
                    const authRepository = app
                        .get(DataSource)
                        .getRepository(AuthSession);
                    await authRepository.delete({ userId });
                }

                const usersRepository = app.get(DataSource).getRepository(User);
                await usersRepository.delete({ email });
            }
        });

        it('rejects profile requests without access token', async () => {
            const result = await request(app.getHttpServer()).get('/users/me');

            expect(result.status).toBe(401);
            expect(result.body.success).toBe(false);
            expect(result.body.data).toBeNull();
            expect(result.body.error).not.toBeNull();
            expect(result.body.error.code).toBe('UNAUTHORIZED');
        });

        it('rejects profile requests with invalid access token', async () => {
            const result = await request(app.getHttpServer())
                .get('/users/me')
                .set('Authorization', 'Bearer invalid-access-token');

            expect(result.status).toBe(401);
            expect(result.body.success).toBe(false);
            expect(result.body.data).toBeNull();
            expect(result.body.error).not.toBeNull();
            expect(result.body.error.code).toBe('UNAUTHORIZED');
        });

        it('rejects valid access token for deleted user', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResult = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResult.status).toBe(201);

                userId = registerResult.body.data.id;

                const loginResult = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });

                expect(loginResult.status).toBe(200);

                const accessToken = loginResult.body.data.accessToken;

                if (userId) {
                    const authRepository = app
                        .get(DataSource)
                        .getRepository(AuthSession);
                    await authRepository.delete({ userId });
                }

                const usersRepository = app.get(DataSource).getRepository(User);
                await usersRepository.delete({ email });

                const meResult = await request(app.getHttpServer())
                    .get('/users/me')
                    .set('Authorization', `Bearer ${accessToken}`)
                    .send();

                expect(meResult.status).toBe(401);
                expect(meResult.body.success).toBe(false);
                expect(meResult.body.data).toBeNull();
                expect(meResult.body.error).not.toBeNull();
                expect(meResult.body.error.code).toBe('UNAUTHORIZED');
            } finally {
                if (userId) {
                    const authRepository = app
                        .get(DataSource)
                        .getRepository(AuthSession);
                    await authRepository.delete({ userId });
                }

                const usersRepository = app.get(DataSource).getRepository(User);
                await usersRepository.delete({ email });
            }
        });

        it.each(['exp', 'iss', 'aud', 'sub'])(
            'rejects a signed access token with invalid %s',
            async (claim) => {
                const usersRepository = app.get(DataSource).getRepository(User);
                const user = await usersRepository.save({
                    email: `user-${randomUUID()}@test.com`,
                    passwordHash: 'password-hash',
                });

                try {
                    const jwtService = app.get(JwtService);
                    const configService = app.get(ConfigService);
                    const now = Math.floor(Date.now() / 1000);

                    const options: Record<typeof claim, JwtSignOptions> = {
                        exp: { expiresIn: 60 },
                        iss: {
                            issuer: `${configService.getOrThrow('JWT_ACCESS_ISSUER')}-invalid`,
                        },
                        aud: {
                            audience: `${configService.getOrThrow('JWT_ACCESS_AUDIENCE')}-invalid`,
                        },
                        sub: {},
                    };

                    const accessToken = jwtService.sign(
                        {
                            sub: claim === 'sub' ? 'not-a-uuid' : user.id,
                            iat: claim === 'exp' ? now - 120 : now,
                        },
                        options[claim],
                    );
                    const result = await request(app.getHttpServer())
                        .get('/users/me')
                        .set('Authorization', `Bearer ${accessToken}`);

                    expect(result.status).toBe(401);
                } finally {
                    await usersRepository.delete({ id: user.id });
                }
            },
        );
    });
});
