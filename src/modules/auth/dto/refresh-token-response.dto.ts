import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenResponseDto {
    @ApiProperty({ type: 'string' })
    accessToken: string;

    @ApiProperty({ type: 'string' })
    refreshToken: string;

    static from(
        accessToken: string,
        refreshToken: string,
    ): RefreshTokenResponseDto {
        return {
            accessToken,
            refreshToken,
        };
    }
}
