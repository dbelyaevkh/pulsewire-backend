import { ApiProperty } from '@nestjs/swagger';
import { User } from '../../users/entities/user.entity.js';

export class ParticipantsResponseDto {
    @ApiProperty({ format: 'uuid' })
    id!: string;

    @ApiProperty({ format: 'email', example: 'user@example.com' })
    email!: string;

    static from(users: User[]) {
        return users.map((user: User): ParticipantsResponseDto => {
            return {
                id: user.id,
                email: user.email,
            };
        });
    }
}
