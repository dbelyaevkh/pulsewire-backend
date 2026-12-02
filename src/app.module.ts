import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { loadConfig } from './config/app.config.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { ResponseInterceptor } from './common/interceptors/response.interceptor.js';
import { AuthGuard } from './modules/auth/guards/auth.guard.js';
import { AccessTokenModule } from './modules/access-token/access-token.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { RealtimeChatModule } from './modules/realtime-chat/realtime-chat.module.js';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: '.env',
            validate: loadConfig,
        }),
        DatabaseModule,
        HealthModule,
        AuthModule,
        AccessTokenModule,
        UsersModule,
        ChatModule,
        RealtimeChatModule,
    ],
    providers: [
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
        { provide: APP_GUARD, useClass: AuthGuard },
    ],
})
export class AppModule {}
