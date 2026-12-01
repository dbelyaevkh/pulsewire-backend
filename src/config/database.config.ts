import { z } from 'zod';
import mongoose from 'mongoose';

export const postgresDsnSchema = z
    .url({
        protocol: /^postgres(?:ql)?$/,
    })
    .superRefine((dsn, ctx) => {
        if (!URL.canParse(dsn)) {
            return;
        }

        const url = new URL(dsn);

        if (!url.hostname) {
            ctx.addIssue({
                code: 'custom',
                message: 'POSTGRES_DSN must contain a hostname',
            });
        }

        if (url.pathname.length <= 1) {
            ctx.addIssue({
                code: 'custom',
                message: 'POSTGRES_DSN must contain a database name',
            });
        }
    });

export const mongoDsnSchema = z
    .string()
    .trim()
    .min(1, 'MONGO_DSN is required')
    .superRefine((dsn, ctx) => {
        try {
            new mongoose.mongo.MongoClient(dsn);
        } catch {
            ctx.addIssue({
                code: 'custom',
                message: 'MONGO_DSN must be a valid MongoDB connection string',
            });
            return;
        }

        const hasDatabaseName =
            /^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+(?=[?#]|$)/.test(dsn);

        if (!hasDatabaseName) {
            ctx.addIssue({
                code: 'custom',
                message: 'MONGO_DSN must contain a database name',
            });
        }
    });
