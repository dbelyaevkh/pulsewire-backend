import {
    ConnectedSocket,
    MessageBody,
    SubscribeMessage,
    WebSocketGateway,
    type OnGatewayDisconnect,
} from '@nestjs/websockets';
import { WebSocket } from 'ws';
import { EventType } from './events/ws-events.js';
import { AccessTokenService } from '../access-token/access-token.service.js';
import { PresenceService } from './presence.service.js';
import { WsAuthDto } from './dto/ws-auth.dto.js';
import { SkipResponseWrap } from '../../common/decorators/skip-response-wrap.decorator.js';
import { UseFilters } from '@nestjs/common';
import { RealtimeChatFilter } from './filter/realtime-chat.filter.js';
import { UsersService } from '../users/users.service.js';

@WebSocketGateway()
@SkipResponseWrap()
@UseFilters(RealtimeChatFilter)
export class RealtimeChatGateway implements OnGatewayDisconnect {
    constructor(
        private readonly accessTokenService: AccessTokenService,
        private readonly presenceService: PresenceService,
        private readonly usersService: UsersService,
    ) {}

    handleDisconnect(client: WebSocket) {
        this.presenceService.remove(client);
    }

    private readonly pendingAuth = new WeakMap<WebSocket, Promise<unknown>>();

    @SubscribeMessage(EventType.Auth)
    async onAuth(
        @ConnectedSocket() client: WebSocket,
        @MessageBody() dto: WsAuthDto,
    ) {
        const previous = this.pendingAuth.get(client) ?? Promise.resolve();
        const current = previous
            .catch(() => undefined)
            .then(() => this.authenticate(client, dto.token));

        this.pendingAuth.set(client, current);

        try {
            return await current;
        } finally {
            if (this.pendingAuth.get(client) === current) {
                this.pendingAuth.delete(client);
            }
        }
    }

    private async authenticate(client: WebSocket, token: string) {
        if (client.readyState !== WebSocket.OPEN) {
            return;
        }

        const { userId, expiresAt } = this.accessTokenService.verify(token);

        if (!this.presenceService.canAuthenticate(client, userId)) {
            return { event: EventType.Error, data: { code: 'USER_MISMATCH' } };
        }

        await this.usersService.updateChatJoinedAtIfNeeded(userId);

        if (client.readyState !== WebSocket.OPEN) {
            return;
        }

        if (!this.presenceService.add(userId, expiresAt, client)) {
            return { event: EventType.Error, data: { code: 'USER_MISMATCH' } };
        }

        return {
            event: EventType.AuthOk,
            data: { userId, expiresAt },
        };
    }
}
