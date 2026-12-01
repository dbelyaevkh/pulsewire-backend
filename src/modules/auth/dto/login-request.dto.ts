import { IsEmail, IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginRequestDto {
    @ApiProperty({
        format: 'email',
        example: 'user@example.com',
        required: true,
    })
    @IsEmail()
    email!: string;

    @ApiProperty({
        format: 'password',
        minLength: 8,
        maxLength: 52,
        required: true,
    })
    @IsString()
    @MinLength(8)
    @MaxLength(52)
    password!: string;
}
