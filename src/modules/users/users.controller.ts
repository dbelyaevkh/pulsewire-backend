import {
    Controller,
    Get,
    HttpStatus,
    UnauthorizedException,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { UserResponseDto } from '../auth/dto/user-response.dto.js';
import { User } from './entities/user.entity.js';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ApiSuccessResponse } from '../../common/decorators/api-success-response.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';

@Controller('users')
@ApiTags('users')
export class UsersController {
    constructor(private readonly usersService: UsersService) {}

    @Get('me')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Returns current user' })
    @ApiSuccessResponse(HttpStatus.OK, UserResponseDto)
    @ApiErrorResponse(HttpStatus.UNAUTHORIZED, 'Unauthorized')
    async getMe(
        @CurrentAuth('userId') userId: string,
    ): Promise<UserResponseDto> {
        const user: User | null = await this.usersService.findById(userId);

        if (user === null) {
            throw new UnauthorizedException('Unauthorized');
        }

        return UserResponseDto.from(user);
    }
}
