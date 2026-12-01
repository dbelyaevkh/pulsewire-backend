import { MigrationInterface, QueryRunner } from 'typeorm';

export class UsersAddChatJoinedAt1796133655587 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE users
            ADD COLUMN chat_joined_at timestamptz NULL DEFAULT NULL
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE users
            DROP COLUMN chat_joined_at
        `);
    }
}
