import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuthTables1795698974878 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE auth_sessions(
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id uuid NOT NULL REFERENCES users(id),
                created_at timestamptz NOT NULL DEFAULT now(),
                expires_at timestamptz NOT NULL,
                revoked_at timestamptz
            )
        `);

        await queryRunner.query(`
            CREATE TABLE refresh_tokens(
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                auth_session_id uuid NOT NULL REFERENCES auth_sessions(id)
                    ON DELETE CASCADE,
                token_hash varchar(64) NOT NULL UNIQUE,
                expires_at timestamptz NOT NULL,
                consumed_at timestamptz NULL
            )
        `);

        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_unique_auth_session_id"
            ON refresh_tokens (auth_session_id)
            WHERE consumed_at IS NULL
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE refresh_tokens`);
        await queryRunner.query(`DROP TABLE auth_sessions`);
    }
}
