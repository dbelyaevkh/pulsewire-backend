import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { WebSocket } from 'ws';
import { createTestApp } from '../../../test/integration/helpers/create-test-app.js';
import { User } from '../users/entities/user.entity.js';
import { PresenceService } from './presence.service.js';

describe('Realtime Chat Gateway', () => {
    let app: INestApplication;
    let url: string;
    let jwt: JwtService;
    let socket: WebSocket;

    async function auth(token: string, client = socket): Promise<unknown> {
        const response = once(client, 'message', {
            signal: AbortSignal.timeout(2000),
        });
        client.send(JSON.stringify({ event: 'auth', data: { token } }));
        const [data] = (await response) as [Buffer];
        return JSON.parse(data.toString());
    }

    async function closeSocket(client: WebSocket) {
        if (client.readyState === WebSocket.CLOSED) return;

        const closed = once(client, 'close', {
            signal: AbortSignal.timeout(2000),
        });
        if (client.readyState === WebSocket.OPEN) {
            client.close();
        }
        await closed;
    }

    beforeAll(async () => {
        app = await createTestApp(true);
        await app.listen(0, '127.0.0.1');
        url = (await app.getUrl()).replace(/^http:/, 'ws:');
        jwt = app.get(JwtService);
    });

    beforeEach(async () => {
        socket = new WebSocket(url);
        await once(socket, 'open', { signal: AbortSignal.timeout(2000) });
    });

    afterEach(async () => {
        if (socket) {
            await closeSocket(socket);
        }
    });

    afterAll(async () => {
        await app?.close();
    });

    it('returns the authenticated user and JWT expiry in Unix seconds', async () => {
        const userId = randomUUID();
        const iat = Math.floor(Date.now() / 1000);
        const token = jwt.sign({ sub: userId, iat }, { expiresIn: 60 });

        await expect(auth(token)).resolves.toEqual({
            event: 'auth.ok',
            data: { userId, expiresAt: iat + 60 },
        });
    });

    it('lists the user as a participant after successful WebSocket auth', async () => {
        const email = `user-${randomUUID()}@test.com`;
        const usersRepository = app.get(DataSource).getRepository(User);
        const server = app.getHttpServer();
        const accessToken = jwt.sign({ sub: randomUUID() });

        try {
            const user = await usersRepository.save({
                email,
                passwordHash: 'password-hash',
            });
            const userId = user.id;
            const iat = Math.floor(Date.now() / 1000);
            const token = jwt.sign({ sub: userId, iat }, { expiresIn: 60 });

            const result = await request(server)
                .get('/chat/participants')
                .set('Authorization', `Bearer ${accessToken}`)
                .expect(200);
            expect(result.body.data).not.toContainEqual({ id: userId, email });

            await expect(auth(token)).resolves.toEqual({
                event: 'auth.ok',
                data: { userId, expiresAt: iat + 60 },
            });

            const participant = await request(server)
                .get('/chat/participants')
                .set('Authorization', `Bearer ${accessToken}`)
                .expect(200);
            expect(participant.body.data).toContainEqual({ id: userId, email });
        } finally {
            await usersRepository.delete({ email });
        }
    });

    it('rejects an empty token with VALIDATION_ERROR', async () => {
        await expect(auth('')).resolves.toEqual({
            event: 'error',
            data: { code: 'VALIDATION_ERROR' },
        });
    });

    it.each([
        ['invalid', () => 'invalid-token'],
        [
            'expired',
            () => {
                const iat = Math.floor(Date.now() / 1000) - 120;
                return jwt.sign({ sub: randomUUID(), iat }, { expiresIn: 60 });
            },
        ],
    ])('rejects an %s token with INVALID_ACCESS_TOKEN', async (_, token) => {
        await expect(auth(token())).resolves.toEqual({
            event: 'error',
            data: { code: 'INVALID_ACCESS_TOKEN' },
        });
    });

    it('updates the expiry when the same user authenticates again', async () => {
        const userId = randomUUID();
        const iat = Math.floor(Date.now() / 1000);
        const originalToken = jwt.sign({ sub: userId, iat }, { expiresIn: 60 });
        const renewedToken = jwt.sign({ sub: userId, iat }, { expiresIn: 120 });

        await expect(auth(originalToken)).resolves.toEqual({
            event: 'auth.ok',
            data: { userId, expiresAt: iat + 60 },
        });
        await expect(auth(renewedToken)).resolves.toEqual({
            event: 'auth.ok',
            data: { userId, expiresAt: iat + 120 },
        });

        const presence = app.get(PresenceService);
        const clock = vi.spyOn(Date, 'now').mockReturnValue((iat + 60) * 1000);
        try {
            expect(presence.getSockets(userId)).toHaveLength(1);
        } finally {
            clock.mockRestore();
        }
    });

    it('rejects a different user on the authenticated socket', async () => {
        const userId = randomUUID();
        const otherUserId = randomUUID();
        const iat = Math.floor(Date.now() / 1000);
        const token = jwt.sign({ sub: userId, iat }, { expiresIn: 60 });
        const otherToken = jwt.sign(
            { sub: otherUserId, iat },
            { expiresIn: 60 },
        );

        await expect(auth(token)).resolves.toEqual({
            event: 'auth.ok',
            data: { userId, expiresAt: iat + 60 },
        });
        await expect(auth(otherToken)).resolves.toEqual({
            event: 'error',
            data: { code: 'USER_MISMATCH' },
        });

        const presence = app.get(PresenceService);
        expect(presence.getSockets(userId)).toHaveLength(1);
        expect(presence.getSockets(otherUserId)).toHaveLength(0);
    });

    it('keeps the second socket when the first socket of the same user disconnects', async ({
        onTestFinished,
    }) => {
        const userId = randomUUID();
        const iat = Math.floor(Date.now() / 1000);
        const token = jwt.sign({ sub: userId, iat }, { expiresIn: 60 });
        const authOk = {
            event: 'auth.ok',
            data: { userId, expiresAt: iat + 60 },
        };
        const presence = app.get(PresenceService);

        await expect(auth(token)).resolves.toEqual(authOk);
        const [firstServerSocket] = presence.getSockets(userId);
        expect(firstServerSocket).toBeDefined();

        const secondSocket = new WebSocket(url);
        onTestFinished(() => closeSocket(secondSocket));
        await once(secondSocket, 'open', { signal: AbortSignal.timeout(2000) });
        await expect(auth(token, secondSocket)).resolves.toEqual(authOk);

        const connectedSockets = presence.getSockets(userId);
        expect(connectedSockets).toHaveLength(2);
        expect(connectedSockets).toContain(firstServerSocket);
        const secondServerSocket = connectedSockets.find(
            (client) => client !== firstServerSocket,
        );
        expect(secondServerSocket).toBeDefined();

        const remove = vi.spyOn(presence, 'remove');
        try {
            await closeSocket(socket);
            await vi.waitFor(() => {
                expect(remove).toHaveBeenCalledExactlyOnceWith(
                    firstServerSocket,
                );
            });

            const remainingSockets = presence.getSockets(userId);
            expect(remainingSockets).toHaveLength(1);
            expect(remainingSockets[0]).toBe(secondServerSocket);
        } finally {
            remove.mockRestore();
        }
    });
});
