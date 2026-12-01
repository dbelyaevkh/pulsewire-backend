import { Module } from '@nestjs/common';
import { AuthSessionService } from './auth-session.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthSession } from './entities/auth-session.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';

@Module({
    imports: [TypeOrmModule.forFeature([AuthSession, RefreshToken])],
    providers: [AuthSessionService],
    exports: [AuthSessionService],
})
export class AuthSessionModule {}
