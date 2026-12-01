export class RotationResultDto {
    accessToken: string;
    refreshToken: string;

    static from(refreshToken: string, accessToken: string) {
        return {
            accessToken,
            refreshToken,
        };
    }
}
