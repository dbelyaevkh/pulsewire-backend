import {
    Column,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { AuthSession } from './auth-session.entity.js';

@Entity('refresh_tokens')
@Index('IDX_unique_auth_session_id', ['authSessionId'], {
    unique: true,
    where: 'consumed_at IS NULL',
})
export class RefreshToken {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ name: 'token_hash', type: 'varchar', length: 64, unique: true })
    tokenHash!: string;

    @Column({ name: 'expires_at', type: 'timestamptz' })
    expiresAt!: Date;

    @Column({ name: 'consumed_at', type: 'timestamptz', nullable: true })
    consumedAt!: Date | null;

    @Column({ name: 'auth_session_id', type: 'uuid' })
    authSessionId!: string;

    @ManyToOne(() => AuthSession, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({
        name: 'auth_session_id',
        foreignKeyConstraintName: 'refresh_tokens_auth_session_id_fkey',
    })
    authSession!: AuthSession;
}
