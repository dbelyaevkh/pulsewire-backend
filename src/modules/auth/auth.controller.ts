import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { RegisterRequestDto } from './dto/register-request.dto.js';
import { LoginRequestDto } from './dto/login-request.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { LoginResponseDto } from './dto/login-response.dto.js';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiSuccessResponse } from '../../common/decorators/api-success-response.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { PublicApi } from './decorators/public.decorator.js';
import { RefreshTokenResponseDto } from './dto/refresh-token-response.dto.js';
import { RefreshTokenRequestDto } from './dto/refresh-token-request.dto.js';
import { LogoutRequestDto } from './dto/logout-request.dto.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) {}

    @Post('register')
    @PublicApi()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Register a new user' })
    @ApiSuccessResponse(HttpStatus.CREATED, UserResponseDto)
    @ApiErrorResponse(HttpStatus.CONFLICT, 'Email already exists')
    @ApiErrorResponse(HttpStatus.BAD_REQUEST, 'Invalid registration data')
    register(@Body() dto: RegisterRequestDto): Promise<UserResponseDto> {
        return this.authService.register(dto);
    }

    @Post('login')
    @PublicApi()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Logs in registered user' })
    @ApiSuccessResponse(HttpStatus.OK, LoginResponseDto)
    @ApiErrorResponse(HttpStatus.UNAUTHORIZED, 'Invalid credentials')
    @ApiErrorResponse(HttpStatus.BAD_REQUEST, 'Invalid login data')
    login(@Body() dto: LoginRequestDto): Promise<LoginResponseDto> {
        return this.authService.login(dto);
    }

    @Post('logout')
    @PublicApi()
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({
        summary: 'Log out',
        description:
            'Revokes the session\'s refresh tokens. Previously issued access tokens remain valid until they expire.',
    })
    @ApiNoContentResponse({ description: 'Logged out successfully' })
    @ApiErrorResponse(HttpStatus.UNAUTHORIZED, 'Invalid refresh token')
    @ApiErrorResponse(HttpStatus.BAD_REQUEST, 'Invalid refresh token')
    logout(@Body() dto: LogoutRequestDto): Promise<void> {
        return this.authService.logout(dto.refreshToken);
    }

    @Post('refresh')
    @PublicApi()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Refresh access and refresh tokens' })
    @ApiSuccessResponse(HttpStatus.OK, RefreshTokenResponseDto)
    @ApiErrorResponse(HttpStatus.UNAUTHORIZED, 'Invalid refresh token')
    @ApiErrorResponse(HttpStatus.BAD_REQUEST, 'Invalid refresh token')
    refresh(
        @Body() dto: RefreshTokenRequestDto,
    ): Promise<RefreshTokenResponseDto> {
        return this.authService.refresh(dto.refreshToken);
    }
}
