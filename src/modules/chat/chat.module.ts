import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';

@Module({
    imports: [UsersModule],
    controllers: [ChatController],
    providers: [ChatService],
})
export class ChatModule {}
