import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { type INestApplication, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import { randomUUID, randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { PasswordHasherService } from './password-hasher.service.js';
import { AuthSession } from '../auth-session/entities/auth-session.entity.js';
import { createTestApp } from '../../../test/integration/helpers/create-test-app.js';
import { AccessTokenService } from '../access-token/access-token.service.js';
import { RefreshToken } from '../auth-session/entities/refresh-token.entity.js';

describe('Auth integration', () => {
    let app: INestApplication;

    beforeAll(async () => {
        app = await createTestApp();

        await app.init();
    });

    afterAll(async () => {
        await app?.close();
    });

    describe('POST /auth/register', () => {
        it('registers a new user', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';

            try {
                const response = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(response.status).toBe(201);
                expect(response.body.success).toBe(true);
                expect(response.body.data.email).toBe(email);
                expect(response.body.error).toBe(null);
                expect(response.body.data).not.toHaveProperty('password');
                expect(response.body.data).not.toHaveProperty('passwordHash');

                const usersService = app.get(UsersService);
                const savedUser =
                    await usersService.findByEmailWithPassword(email);

                if (savedUser === null) {
                    throw new NotFoundException('User not found');
                }

                expect(response.body.data.id).toBe(savedUser.id);
                expect(response.body.data.createdAt).toBe(
                    savedUser.createdAt.toISOString(),
                );

                const passwordHashService = app.get(PasswordHasherService);

                const result = await passwordHashService.verify(
                    savedUser.passwordHash,
                    password,
                );

                expect(result).toBe(true);
            } finally {
                const usersRepository = app.get(DataSource).getRepository(User);
                await usersRepository.delete({ email });
            }
        });

        it('rejects invalid registration data', async () => {
            const email = 'not-an-email';
            const password = 'short';

            const response = await request(app.getHttpServer())
                .post('/auth/register')
                .send({ email, password });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.data).toBeNull();
            expect(response.body.error.code).toBe('BAD_REQUEST');
            expect(response.body.error.details).toEqual(
                expect.arrayContaining([
                    expect.stringMatching(/^email\b/),
                    expect.stringMatching(/^password\b/),
                ]),
            );
        });

        it('rejects registration with an existing email', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';

            try {
                const validResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                const invalidResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(validResponse.status).toBe(201);
                expect(validResponse.body.success).toBe(true);
                expect(invalidResponse.status).toBe(409);
                expect(invalidResponse.body.error.code).toBe('CONFLICT');
                expect(invalidResponse.body.success).toBe(false);
            } finally {
                const usersRepository = app.get(DataSource).getRepository(User);
                await usersRepository.delete({ email });
            }
        });
    });

    describe('POST /auth/login', () => {
        it('logs in user with valid credentials', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResponse.status).toBe(201);

                userId = registerResponse.body.data.id;

                const response = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });

                expect(response.status).toBe(200);
                expect(response.body.success).toBe(true);
                expect(response.body.error).toBeNull();
                expect(response.body.data).not.toBeNull();
                expect(response.body.data).toHaveProperty('accessToken');
                expect(response.body.data).toHaveProperty('refreshToken');
                expect(response.body.data).toHaveProperty('user');
                expect(typeof response.body.data.accessToken).toBe('string');
                expect(typeof response.body.data.refreshToken).toBe('string');
                expect(
                    response.body.data.accessToken.length,
                ).toBeGreaterThanOrEqual(1);
                expect(
                    response.body.data.refreshToken.length,
                ).toBeGreaterThanOrEqual(1);
                expect(response.body.data.user).not.toBe(null);
                expect(response.body.data.user.id).toBe(userId);
                expect(response.body.data.user).not.toHaveProperty(
                    'passwordHash',
                );
                expect(response.body.data.user).not.toHaveProperty('password');

                const usersService = app.get(UsersService);
                const savedUser: User | null = await usersService.findById(
                    response.body.data.user.id,
                );

                if (savedUser === null) {
                    throw new NotFoundException('User not found');
                }

                expect(response.body.data.user.id).toBe(savedUser.id);
                expect(response.body.data.user.email).toBe(savedUser.email);
                expect(response.body.data.user.createdAt).toBe(
                    savedUser.createdAt.toISOString(),
                );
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

        it('rejects login with unknown credentials', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'invalid-password';

            const response = await request(app.getHttpServer())
                .post('/auth/login')
                .send({ email, password });

            expect(response.status).toBe(401);
            expect(response.body.data).toBeNull();
            expect(response.body.error).not.toBeNull();
            expect(response.body.error.code).toBe('UNAUTHORIZED');
            expect(response.body.error.message).toBe('Invalid credentials');
        });

        it('rejects login with invalid password', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            const invalidPassword = 'invalid-password';
            let userId: string | undefined;

            try {
                const registerResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResponse.status).toBe(201);

                userId = registerResponse.body.data.id;

                const response = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password: invalidPassword });

                expect(response.status).toBe(401);
                expect(response.body.data).toBeNull();
                expect(response.body.error).not.toBeNull();
                expect(response.body.error.code).toBe('UNAUTHORIZED');
                expect(response.body.error.message).toBe('Invalid credentials');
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

        it('rejects login with invalid data', async () => {
            const email = 'not-an-email';
            const password = 'short';

            const response = await request(app.getHttpServer())
                .post('/auth/login')
                .send({ email, password });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.data).toBeNull();
            expect(response.body.error.code).toBe('BAD_REQUEST');
            expect(response.body.error.details).toEqual(
                expect.arrayContaining([
                    expect.stringMatching(/^email\b/),
                    expect.stringMatching(/^password\b/),
                ]),
            );
        });
    });

    describe('POST /auth/logout', () => {
        it('returns 204 when logging out with valid refresh token', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResponse.status).toBe(201);

                userId = registerResponse.body.data.id;

                const loginResponse = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });

                expect(loginResponse.status).toBe(200);

                const refreshToken = loginResponse.body.data.refreshToken;

                const logoutResponse = await request(app.getHttpServer())
                    .post('/auth/logout')
                    .send({ refreshToken });

                expect(logoutResponse.status).toBe(204);
                expect(logoutResponse.text).toBe('');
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

        it('returns 204 when logging out again with the same refresh token', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResponse.status).toBe(201);

                userId = registerResponse.body.data.id;

                const loginResponse = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });

                expect(loginResponse.status).toBe(200);

                const refreshToken = loginResponse.body.data.refreshToken;

                const logoutResponse = await request(app.getHttpServer())
                    .post('/auth/logout')
                    .send({ refreshToken });

                expect(logoutResponse.status).toBe(204);

                const secondLogoutResponse = await request(app.getHttpServer())
                    .post('/auth/logout')
                    .send({ refreshToken });

                expect(secondLogoutResponse.status).toBe(204);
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

        it('returns 401 when logging out with unknown refresh token', async () => {
            const refreshToken = randomBytes(32).toString('base64url');

            const response = await request(app.getHttpServer())
                .post('/auth/logout')
                .send({ refreshToken });

            expect(response.status).toBe(401);
        });

        it('returns 400 when logging out with empty refresh token', async () => {
            const response = await request(app.getHttpServer())
                .post('/auth/logout')
                .send({ refreshToken: '' });

            expect(response.status).toBe(400);
        });
    });

    describe('POST /auth/refresh', () => {
        it('return 200 when refreshing token with valid refresh token', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResponse.status).toBe(201);

                userId = registerResponse.body.data.id;

                const loginResponse = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });

                expect(loginResponse.status).toBe(200);

                const refreshToken = loginResponse.body.data.refreshToken;

                const refreshResponse = await request(app.getHttpServer())
                    .post('/auth/refresh')
                    .send({ refreshToken });

                expect(refreshResponse.status).toBe(200);
                expect(refreshResponse.body.data.refreshToken).not.toBe(
                    refreshToken,
                );
                expect(refreshResponse.body.data).toHaveProperty('accessToken');
                expect(refreshResponse.body.data).toHaveProperty(
                    'refreshToken',
                );
                expect(typeof refreshResponse.body.data.accessToken).toBe(
                    'string',
                );
                expect(typeof refreshResponse.body.data.refreshToken).toBe(
                    'string',
                );
                expect(
                    refreshResponse.body.data.accessToken.length,
                ).toBeGreaterThanOrEqual(1);
                expect(
                    refreshResponse.body.data.refreshToken.length,
                ).toBeGreaterThanOrEqual(1);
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

        it('revokes the session when a used refresh token is reused', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });
                expect(registerResponse.status).toBe(201);
                userId = registerResponse.body.data.id;

                const loginResponse = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });
                expect(loginResponse.status).toBe(200);
                const originalToken = loginResponse.body.data.refreshToken;

                const rotationResponse = await request(app.getHttpServer())
                    .post('/auth/refresh')
                    .send({ refreshToken: originalToken });
                expect(rotationResponse.status).toBe(200);

                const rotatedToken = rotationResponse.body.data.refreshToken;
                expect(rotatedToken).toEqual(expect.any(String));
                expect(rotatedToken).not.toBe('');
                expect(rotatedToken).not.toBe(originalToken);

                const reuseResponse = await request(app.getHttpServer())
                    .post('/auth/refresh')
                    .send({ refreshToken: originalToken });
                expect(reuseResponse.status).toBe(401);

                const revokedSessionResponse = await request(
                    app.getHttpServer(),
                )
                    .post('/auth/refresh')
                    .send({ refreshToken: rotatedToken });
                expect(revokedSessionResponse.status).toBe(401);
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

        it('returns 401 when refreshing token after logout', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;

            try {
                const registerResponse = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send({ email, password });

                expect(registerResponse.status).toBe(201);

                userId = registerResponse.body.data.id;

                const loginResponse = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email, password });

                expect(loginResponse.status).toBe(200);

                const refreshToken = loginResponse.body.data.refreshToken;

                const logoutResponse = await request(app.getHttpServer())
                    .post('/auth/logout')
                    .send({ refreshToken });
                expect(logoutResponse.status).toBe(204);

                const refreshResponse = await request(app.getHttpServer())
                    .post('/auth/refresh')
                    .send({ refreshToken });

                expect(refreshResponse.status).toBe(401);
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

        it('returns 401 when refreshing token with unknown refresh token', async () => {
            const refreshToken = randomBytes(32).toString('base64url');

            const response = await request(app.getHttpServer())
                .post('/auth/refresh')
                .send({ refreshToken });

            expect(response.status).toBe(401);
        });

        it('return 400 when refreshing token with empty refresh token', async () => {
            const response = await request(app.getHttpServer())
                .post('/auth/refresh')
                .send({ refreshToken: '' });

            expect(response.status).toBe(400);
        });

        describe('rotation edge cases', () => {
            let userId: string | undefined;
            let refreshToken: string;

            const refresh = (token = refreshToken) =>
                request(app.getHttpServer())
                    .post('/auth/refresh')
                    .send({ refreshToken: token });

            beforeEach(async () => {
                userId = undefined;
                const credentials = {
                    email: `user-${randomUUID()}@test.com`,
                    password: 'test-password',
                };

                const registration = await request(app.getHttpServer())
                    .post('/auth/register')
                    .send(credentials)
                    .expect(201);

                userId = registration.body.data.id;

                const login = await request(app.getHttpServer())
                    .post('/auth/login')
                    .send(credentials)
                    .expect(200);

                refreshToken = login.body.data.refreshToken;
            });

            afterEach(async () => {
                if (userId === undefined) {
                    return;
                }

                const db = app.get(DataSource);
                await db.getRepository(AuthSession).delete({ userId });
                await db.getRepository(User).delete({ id: userId });
            });

            it('allows retrying with the same refresh token after signing fails', async () => {
                const sign = vi
                    .spyOn(app.get(AccessTokenService), 'signAsync')
                    .mockRejectedValueOnce(
                        new Error('Simulated signing failure'),
                    );

                try {
                    await refresh().expect(500);
                    expect(sign).toHaveBeenCalledTimes(1);

                    const retry = await refresh().expect(200);
                    expect(retry.body.data.accessToken).toEqual(
                        expect.any(String),
                    );
                    expect(retry.body.data.refreshToken).not.toBe(refreshToken);
                } finally {
                    sign.mockRestore();
                }
            });

            it('revokes the session when two requests refresh the same token', async () => {
                const responses = await Promise.all([refresh(), refresh()]);

                expect(responses.map(({ status }) => status).sort()).toEqual([
                    200, 401,
                ]);

                const success = responses.find(({ status }) => status === 200);
                const rotatedToken = success?.body.data.refreshToken;
                expect(rotatedToken).toEqual(expect.any(String));
                expect(rotatedToken).not.toBe(refreshToken);

                await refresh(rotatedToken).expect(401);
            });

            it('rejects an expired refresh token in an active session', async () => {
                const db = app.get(DataSource);
                const session = await db
                    .getRepository(AuthSession)
                    .findOneByOrFail({ userId });

                await db
                    .getRepository(RefreshToken)
                    .update(
                        { authSessionId: session.id },
                        { expiresAt: new Date(Date.now() - 60_000) },
                    );

                await refresh().expect(401);
            });

            it('rejects an unexpired refresh token in an expired session', async () => {
                await app
                    .get(DataSource)
                    .getRepository(AuthSession)
                    .update(
                        { userId },
                        { expiresAt: new Date(Date.now() - 60_000) },
                    );

                await refresh().expect(401);
            });
        });
    });
});
