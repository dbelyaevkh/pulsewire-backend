import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

const DUMMY_PASSWORD_HASH =
    '$argon2id$v=19$m=65536,t=3,p=4$4Crss5rLKA3LqpJCFcbPrg$uiB4GGYDG5JK8XKmY/sPeoJpuRUV9bsvX+sK4nS9V3o';

@Injectable()
export class PasswordHasherService {
    hash(password: string): Promise<string> {
        return argon2.hash(password);
    }

    verify(passwordHash: string, password: string): Promise<boolean> {
        return argon2.verify(passwordHash, password);
    }

    async verifyDummyPassword(password: string): Promise<void> {
        await argon2.verify(DUMMY_PASSWORD_HASH, password);
    }
}
