import { ApiProperty } from '@nestjs/swagger';
import { UserResponseDto } from './user-response.dto.js';
import { User } from '../../users/entities/user.entity.js';

export class LoginResponseDto {
    @ApiProperty({ type: 'string' })
    accessToken!: string;

    @ApiProperty({ type: 'string' })
    refreshToken!: string;

    @ApiProperty({ type: UserResponseDto })
    user!: UserResponseDto;

    static from(accessToken: string, refreshToken: string, user: User) {
        return {
            accessToken: accessToken,
            refreshToken: refreshToken,
            user: UserResponseDto.from(user),
        };
    }
}
