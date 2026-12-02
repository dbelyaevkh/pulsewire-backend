import { Injectable } from '@nestjs/common';
import { WebSocket } from 'ws';

interface SocketAuthState {
    userId: string;
    expiresAt: number;
}

@Injectable()
export class PresenceService {
    private readonly byUser = new Map<string, Set<WebSocket>>();
    private readonly bySocket = new Map<WebSocket, SocketAuthState>();

    add(userId: string, expiresAt: number, client: WebSocket): boolean {
        if (!this.canAuthenticate(client, userId)) {
            return false;
        }

        const sockets = this.byUser.get(userId) ?? new Set<WebSocket>();
        sockets.add(client);
        this.byUser.set(userId, sockets);
        this.bySocket.set(client, { userId, expiresAt });

        return true;
    }

    remove(client: WebSocket) {
        const socketAuthState: SocketAuthState | undefined =
            this.bySocket.get(client);
        if (socketAuthState === undefined) return;

        this.bySocket.delete(client);
        const sockets = this.byUser.get(socketAuthState.userId);
        sockets?.delete(client);

        if (sockets?.size === 0) {
            this.byUser.delete(socketAuthState.userId);
        }
    }

    getSockets(userId: string): WebSocket[] {
        const now = Math.floor(Date.now() / 1000);
        const saved = [...(this.byUser.get(userId) ?? [])];
        const filtered = saved.filter((client: WebSocket): boolean => {
            const socketAuthState: SocketAuthState | undefined =
                this.bySocket.get(client);

            if (
                socketAuthState &&
                socketAuthState.expiresAt > now &&
                client.readyState === WebSocket.OPEN
            ) {
                return true;
            }

            return false;
        });

        return filtered;
    }

    canAuthenticate(client: WebSocket, userId: string): boolean {
        const state = this.bySocket.get(client);
        return state === undefined || state.userId === userId;
    }
}
