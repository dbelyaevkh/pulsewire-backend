import { Module } from '@nestjs/common';
import { RealtimeChatGateway } from './realtime-chat.gateway.js';
import { AccessTokenModule } from '../access-token/access-token.module.js';
import { PresenceService } from './presence.service.js';

@Module({
    imports: [AccessTokenModule],
    providers: [RealtimeChatGateway, PresenceService],
})
export class RealtimeChatModule {}
