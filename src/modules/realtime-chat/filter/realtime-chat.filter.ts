import {
    type ArgumentsHost,
    type ExceptionFilter,
    Catch,
    BadRequestException,
    UnauthorizedException,
    Logger,
} from '@nestjs/common';
import { WebSocket } from 'ws';
import { EventType } from '../events/ws-events.js';

@Catch()
export class RealtimeChatFilter implements ExceptionFilter {
    private readonly logger = new Logger(RealtimeChatFilter.name);

    catch(exception: unknown, host: ArgumentsHost) {
        const client = host.switchToWs().getClient<WebSocket>();

        let code: string;

        if (exception instanceof BadRequestException) {
            code = 'VALIDATION_ERROR';
        } else if (exception instanceof UnauthorizedException) {
            code = 'INVALID_ACCESS_TOKEN';
        } else {
            code = 'INTERNAL_SERVER_ERROR';
            this.logger.error(
                'WebSocket handler failed',
                exception instanceof Error ? exception.stack : undefined,
            );
        }

        if (client.readyState === WebSocket.OPEN) {
            client.send(
                JSON.stringify({ event: EventType.Error, data: { code } }),
            );
        }
    }
}
