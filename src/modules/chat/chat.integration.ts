import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestApp } from '../../../test/integration/helpers/create-test-app.js';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AuthSession } from '../auth-session/entities/auth-session.entity.js';
import { User } from '../users/entities/user.entity.js';

describe('Chat integration', () => {
    let app: INestApplication;

    beforeAll(async () => {
        app = await createTestApp();

        await app.init();
    });

    afterAll(async () => {
        await app?.close();
    });

    describe('GET /chat/participants', () => {
        it('returns chat participants excluding current user', async () => {
            const email = `user-${randomUUID()}@test.com`;
            const participantEmail = `user-${randomUUID()}@test.com`;
            const nonParticipantEmail = `user-${randomUUID()}@test.com`;
            const password = 'test-password';
            let userId: string | undefined;
            let participantId: string | undefined;

            try {
                const server = app.getHttpServer();

                const currentUser = await request(server)
                    .post('/auth/register')
                    .send({ email, password })
                    .expect(201);
                userId = currentUser.body.data.id;

                const participant = await request(server)
                    .post('/auth/register')
                    .send({ email: participantEmail, password })
                    .expect(201);
                participantId = participant.body.data.id;

                await request(server)
                    .post('/auth/register')
                    .send({ email: nonParticipantEmail, password })
                    .expect(201);

                const login = await request(server)
                    .post('/auth/login')
                    .send({ email, password })
                    .expect(200);

                const usersRepository = app.get(DataSource).getRepository(User);
                const chatJoinedAt = new Date();

                await usersRepository.update({ email }, { chatJoinedAt });
                await usersRepository.update(
                    { email: participantEmail },
                    { chatJoinedAt },
                );

                const result = await request(server)
                    .get('/chat/participants')
                    .set(
                        'Authorization',
                        `Bearer ${login.body.data.accessToken}`,
                    )
                    .expect(200);

                expect(result.body.data).toEqual([
                    { id: participantId, email: participantEmail },
                ]);
            } finally {
                const dataSource = app.get(DataSource);

                const usersRepository = dataSource.getRepository(User);
                const authSessionRepository =
                    dataSource.getRepository(AuthSession);

                if (userId) {
                    await authSessionRepository.delete({ userId });
                }
                if (participantId) {
                    await authSessionRepository.delete({
                        userId: participantId,
                    });
                }

                await usersRepository.delete({ email });
                await usersRepository.delete({ email: participantEmail });
                await usersRepository.delete({ email: nonParticipantEmail });
            }
        });

        it('returns 401 without an access token', async () => {
            const result = await request(app.getHttpServer()).get(
                '/chat/participants',
            );

            expect(result.status).toBe(401);
        });

        it('returns empty list when there are no other chat participants', async () => {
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
                    const usersRepository = app
                        .get(DataSource)
                        .getRepository(User);
                    await usersRepository.update(userId, {
                        chatJoinedAt: new Date(),
                    });
                }

                const participantsResult = await request(app.getHttpServer())
                    .get('/chat/participants')
                    .set('Authorization', `Bearer ${accessToken}`);

                expect(participantsResult.status).toBe(200);
                expect(participantsResult.body.data).toEqual([]);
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
    });
});
