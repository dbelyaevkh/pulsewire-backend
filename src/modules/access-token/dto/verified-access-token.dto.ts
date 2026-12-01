export class VerifiedAccessTokenDto {
    userId: string;
    expiresAt: Date;

    static from(userId: string, expiresAt: Date) {
        return { userId, expiresAt };
    }
}
