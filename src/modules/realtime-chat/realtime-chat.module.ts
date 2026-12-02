import { Module } from '@nestjs/common';
import { RealtimeChatGateway } from './realtime-chat.gateway.js';
import { AccessTokenModule } from '../access-token/access-token.module.js';
import { PresenceService } from './presence.service.js';
import { UsersModule } from '../users/users.module.js';

@Module({
    imports: [AccessTokenModule, UsersModule],
    providers: [RealtimeChatGateway, PresenceService],
})
export class RealtimeChatModule {}
