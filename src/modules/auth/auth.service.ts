import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import { PasswordHasherService } from './password-hasher.service.js';
import { AccessTokenService } from '../access-token/access-token.service.js';
import { AuthSessionService } from '../auth-session/auth-session.service.js';
import { RegisterRequestDto } from './dto/register-request.dto.js';
import { LoginRequestDto } from './dto/login-request.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { LoginResponseDto } from './dto/login-response.dto.js';
import { User } from '../users/entities/user.entity.js';
import { RefreshTokenResponseDto } from './dto/refresh-token-response.dto.js';
import { RotationResultDto } from '../auth-session/dto/rotation-result.dto.js';

@Injectable()
export class AuthService {
    constructor(
        private readonly passwordHasher: PasswordHasherService,
        private readonly usersService: UsersService,
        private readonly accessTokenService: AccessTokenService,
        private readonly authSessionService: AuthSessionService,
    ) {}

    async register(dto: RegisterRequestDto): Promise<UserResponseDto> {
        const password = await this.passwordHasher.hash(dto.password);
        const user: User = await this.usersService.createUser(
            dto.email,
            password,
        );

        return UserResponseDto.from(user);
    }

    async login(dto: LoginRequestDto): Promise<LoginResponseDto> {
        const user: User | null =
            await this.usersService.findByEmailWithPassword(dto.email);

        if (user === null) {
            await this.passwordHasher.verifyDummyPassword(dto.password);
            throw new UnauthorizedException('Invalid credentials');
        }

        const result: boolean = await this.passwordHasher.verify(
            user.passwordHash,
            dto.password,
        );

        if (!result) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const accessToken = await this.accessTokenService.signAsync(user.id);
        const refreshToken = await this.authSessionService.generateRefreshToken(
            user.id,
        );

        return LoginResponseDto.from(accessToken, refreshToken, user);
    }

    async logout(refreshToken: string): Promise<void> {
        return this.authSessionService.revokeSessionByRefreshToken(
            refreshToken,
        );
    }

    async refresh(refreshToken: string): Promise<RefreshTokenResponseDto> {
        const rotationResult: RotationResultDto =
            await this.authSessionService.refreshToken(refreshToken, (userId) =>
                this.accessTokenService.signAsync(userId),
            );

        return RefreshTokenResponseDto.from(
            rotationResult.accessToken,
            rotationResult.refreshToken,
        );
    }
}
