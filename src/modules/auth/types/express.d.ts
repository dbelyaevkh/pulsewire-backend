import { VerifiedAccessTokenDto } from '../../access-token/dto/verified-access-token.dto.ts';

declare global {
    namespace Express {
        interface Request {
            auth?: VerifiedAccessTokenDto;
        }
    }
}

export {};
