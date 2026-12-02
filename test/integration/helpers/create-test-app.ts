import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../../src/modules/auth/auth.module.js';
import { createTestDataSource } from './create-test-data-source.js';
import { ConfigModule } from '@nestjs/config';
import { loadConfig } from '../../../src/config/app.config.js';
import { APP_FILTER, APP_INTERCEPTOR, APP_GUARD } from '@nestjs/core';
import { AllExceptionsFilter } from '../../../src/common/filters/all-exceptions.filter.js';
import { ResponseInterceptor } from '../../../src/common/interceptors/response.interceptor.js';
import { AuthGuard } from '../../../src/modules/auth/guards/auth.guard.js';
import { AccessTokenModule } from '../../../src/modules/access-token/access-token.module.js';
import { ChatModule } from '../../../src/modules/chat/chat.module.js';
import { RealtimeChatModule } from '../../../src/modules/realtime-chat/realtime-chat.module.js';
import { WsAdapter } from '@nestjs/platform-ws';

export async function createTestApp(
    webSocket: boolean = false,
): Promise<INestApplication> {
    const webSocketModules = webSocket ? [RealtimeChatModule] : [];

    const module = Test.createTestingModule({
        imports: [
            TypeOrmModule.forRoot(createTestDataSource().options),
            ConfigModule.forRoot({
                isGlobal: true,
                envFilePath: '.env.test',
                validate: loadConfig,
            }),
            AuthModule,
            AccessTokenModule,
            ChatModule,
            ...webSocketModules,
        ],
        providers: [
            { provide: APP_FILTER, useClass: AllExceptionsFilter },
            { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
            { provide: APP_GUARD, useClass: AuthGuard },
        ],
    });

    const moduleRef = await module.compile();

    const app = moduleRef.createNestApplication();

    if (webSocket) {
        app.useWebSocketAdapter(new WsAdapter(app));
    }

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }),
    );

    return app;
}
