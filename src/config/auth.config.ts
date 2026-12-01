import { z } from 'zod';

export const jwtAccessSecretSchema = z
    .string()
    .regex(
        /^[0-9a-fA-F]{64}$/,
        'JWT_ACCESS_SECRET must be a 64-character hex string',
    );

export const jwtAccessIssuerSchema = z.string().trim().min(1);

export const jwtAccessAudienceSchema = z.string().trim().min(1);

export const jwtAccessTtlSecondsSchema = z
    .string()
    .regex(/^\d+$/, 'JWT_ACCESS_TTL_SECONDS must contain only decimal digits')
    .pipe(z.coerce.number<string>().int().min(1))
    .default(900);
