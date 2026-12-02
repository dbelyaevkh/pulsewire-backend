import { IsNotEmpty, IsString } from 'class-validator';

export class WsAuthDto {
    @IsString()
    @IsNotEmpty()
    token!: string;
}
