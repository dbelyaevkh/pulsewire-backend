import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from './config/app.config.js';
import { AppConfigError } from './config/errors/app-config.error.js';
import { WsAdapter } from '@nestjs/platform-ws';

async function bootstrap() {
    let app: INestApplication | undefined;

    try {
        app = await NestFactory.create(AppModule, {
            abortOnError: false,
        });

        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                forbidNonWhitelisted: true,
                transform: true,
            }),
        );

        const swaggerConfig = new DocumentBuilder()
            .setTitle('Pulsewire API')
            .setDescription(
                [
                    'Pulsewire backend API',
                    '',
                    '### WebSocket API',
                    '',
                    'Connect to `ws://127.0.0.1:3000` with the default local settings.',
                    '',
                    '1. Get an access token from `POST /auth/login`.',
                    '2. Send `{"event":"auth","data":{"token":"<accessToken>"}}`.',
                    '3. Expect `{"event":"auth.ok","data":{"userId":"<uuid>","expiresAt":1796212800}}`.',
                    '',
                    '`expiresAt` is a Unix timestamp in seconds. After `POST /auth/refresh`, send `auth` again on the same connection with the new access token.',
                    '',
                    '[Full WebSocket contract and Postman examples](https://github.com/dbelyaevkh/pulsewire-backend#websocket-api)',
                ].join('\n'),
            )
            .setVersion('0.0.1')
            .addBearerAuth()
            .build();

        const documentFactory = () =>
            SwaggerModule.createDocument(app!, swaggerConfig);

        SwaggerModule.setup('swagger', app, documentFactory, {
            jsonDocumentUrl: 'swagger/openapi.json',
            swaggerOptions: { persistAuthorization: true },
        });

        app.useWebSocketAdapter(new WsAdapter(app));

        const configService =
            app.get<ConfigService<AppConfig, true>>(ConfigService);

        const host: string = configService.getOrThrow('HOST', {
            infer: true,
        });
        const port: number = configService.getOrThrow('PORT', {
            infer: true,
        });

        await app.listen(port, host);
    } catch (error: unknown) {
        console.error('app.startup_failed');

        if (error instanceof AppConfigError) {
            console.error(`Invalid config: ${error.details}`);
        }

        process.exitCode = 1;

        try {
            await app?.close();
        } catch {
            console.error('app.shutdown_failed');
        }
    }
}

await bootstrap();
