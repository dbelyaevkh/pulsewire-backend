export class VerifiedAccessTokenDto {
    userId: string;
    expiresAt: number;

    static from(userId: string, expiresAt: number) {
        return { userId, expiresAt };
    }
}
