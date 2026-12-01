import { Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenRequestDto {
    @ApiProperty({
        description: 'base64url refresh token',
        pattern: /^[A-Za-z0-9_-]{43}$/.source,
    })
    @Matches(/^[A-Za-z0-9_-]{43}$/)
    refreshToken!: string;
}
