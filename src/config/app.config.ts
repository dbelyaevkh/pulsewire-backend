import { z } from 'zod';
import { readCli } from '../utils/cli/read.cli.js';
import { AppConfigError } from './errors/app-config.error.js';
import { postgresDsnSchema, mongoDsnSchema } from './database.config.js';
import {
    jwtAccessSecretSchema,
    jwtAccessIssuerSchema,
    jwtAccessAudienceSchema,
    jwtAccessTtlSecondsSchema,
} from './auth.config.js';

const portSchema = z
    .string()
    .regex(/^\d+$/, 'PORT must contain only decimal digits')
    .pipe(z.coerce.number<string>().int().min(1).max(65535))
    .default(3000);

const envSchema = z.object({
    APP_NAME: z.string(),
    HOST: z.hostname(),
    PORT: portSchema,
    POSTGRES_DSN: postgresDsnSchema,
    MONGO_DSN: mongoDsnSchema,
    JWT_ACCESS_SECRET: jwtAccessSecretSchema,
    JWT_ACCESS_ISSUER: jwtAccessIssuerSchema,
    JWT_ACCESS_AUDIENCE: jwtAccessAudienceSchema,
    JWT_ACCESS_TTL_SECONDS: jwtAccessTtlSecondsSchema,
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(
    config: Record<string, unknown>,
    argv: string[] = process.argv.slice(2),
): AppConfig {
    const result = envSchema.safeParse({ ...config, ...readCli(argv) });

    if (!result.success) {
        const details = result.error.issues
            .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
            .join('; ');
        throw new AppConfigError(details, 'app.startup_failed');
    }

    return result.data;
}
