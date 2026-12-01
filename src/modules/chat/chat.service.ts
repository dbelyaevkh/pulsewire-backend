import { Injectable } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import { ParticipantsResponseDto } from './dto/participants-response.dto.js';

@Injectable()
export class ChatService {
    constructor(private readonly usersService: UsersService) {}

    async getParticipants(userId: string): Promise<ParticipantsResponseDto[]> {
        const users =
            await this.usersService.getChatJoinedUsersExcludingId(userId);

        return ParticipantsResponseDto.from(users);
    }
}
