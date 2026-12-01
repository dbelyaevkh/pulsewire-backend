import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ApiSuccessResponse } from '../../common/decorators/api-success-response.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { ChatService } from './chat.service.js';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { ParticipantsResponseDto } from './dto/participants-response.dto.js';

@Controller('chat')
export class ChatController {
    constructor(private readonly chatService: ChatService) {}

    @Get('participants')
    @ApiBearerAuth()
    @ApiOperation({
        summary:
            'List users who have joined the chat, excluding the current user',
    })
    @ApiSuccessResponse(HttpStatus.OK, ParticipantsResponseDto, {
        isArray: true,
    })
    @ApiErrorResponse(HttpStatus.UNAUTHORIZED, 'Unauthorized')
    getParticipants(
        @CurrentAuth('userId') userId: string,
    ): Promise<ParticipantsResponseDto[]> {
        return this.chatService.getParticipants(userId);
    }
}
