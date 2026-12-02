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
import { VerifiedAccessTokenDto } from '../access-token/dto/verified-access-token.dto.js';
import { WsAuthDto } from './dto/ws-auth.dto.js';
import { SkipResponseWrap } from '../../common/decorators/skip-response-wrap.decorator.js';
import { UseFilters } from '@nestjs/common';
import { RealtimeChatFilter } from './filter/realtime-chat.filter.js';

@WebSocketGateway()
@SkipResponseWrap()
@UseFilters(RealtimeChatFilter)
export class RealtimeChatGateway implements OnGatewayDisconnect {
    constructor(
        private readonly accessTokenService: AccessTokenService,
        private readonly presenceService: PresenceService,
    ) {}

    handleDisconnect(client: WebSocket) {
        this.presenceService.remove(client);
    }

    @SubscribeMessage(EventType.Auth)
    async onAuth(
        @ConnectedSocket() client: WebSocket,
        @MessageBody() dto: WsAuthDto,
    ) {
        const verifiedAccessToken: VerifiedAccessTokenDto =
            this.accessTokenService.verify(dto.token);

        const result = this.presenceService.add(
            verifiedAccessToken.userId,
            verifiedAccessToken.expiresAt,
            client,
        );

        if (result) {
            return {
                event: EventType.AuthOk,
                data: {
                    userId: verifiedAccessToken.userId,
                    expiresAt: verifiedAccessToken.expiresAt,
                },
            };
        } else {
            return { event: EventType.Error, data: { code: 'USER_MISMATCH' } };
        }
    }
}
