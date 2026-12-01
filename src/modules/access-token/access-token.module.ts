import { Module } from '@nestjs/common';
import { AccessTokenService } from './access-token.service.js';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
    imports: [
        JwtModule.registerAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => {
                const secretHex: string =
                    configService.getOrThrow('JWT_ACCESS_SECRET');
                return {
                    secret: Buffer.from(secretHex, 'hex'),
                    signOptions: {
                        algorithm: 'HS256',
                        issuer: configService.getOrThrow('JWT_ACCESS_ISSUER'),
                        audience: configService.getOrThrow(
                            'JWT_ACCESS_AUDIENCE',
                        ),
                        expiresIn: configService.getOrThrow(
                            'JWT_ACCESS_TTL_SECONDS',
                        ),
                    },
                };
            },
        }),
    ],
    providers: [AccessTokenService],
    exports: [AccessTokenService],
})
export class AccessTokenModule {}
