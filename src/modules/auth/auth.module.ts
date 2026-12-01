import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PasswordHasherService } from './password-hasher.service.js';
import { AccessTokenModule } from '../access-token/access-token.module.js';
import { AuthSessionModule } from '../auth-session/auth-session.module.js';

@Module({
    imports: [UsersModule, AccessTokenModule, AuthSessionModule],
    controllers: [AuthController],
    providers: [AuthService, PasswordHasherService],
})
export class AuthModule {}
