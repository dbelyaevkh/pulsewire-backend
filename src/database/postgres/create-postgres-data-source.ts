import { DataSource } from 'typeorm';
import { makePostgresOptions } from './database.options.js';

// Entities
import { User } from '../../modules/users/entities/user.entity.js';
import { AuthSession } from '../../modules/auth-session/entities/auth-session.entity.js';
import { RefreshToken } from '../../modules/auth-session/entities/refresh-token.entity.js';

// Migrations
import { CreateUsers1795536190147 } from './migrations/1795536190147-CreateUsers.js';
import { CreateAuthTables1795698974878 } from './migrations/1795698974878-CreateAuthTables.js';
import { UsersAddChatJoinedAt1796133655587 } from './migrations/1796133655587-UsersAddChatJoinedAt.js';

export function createPostgresDataSource(dsn: string): DataSource {
    return new DataSource({
        ...makePostgresOptions(dsn),
        entities: [User, AuthSession, RefreshToken],
        migrations: [
            CreateUsers1795536190147,
            CreateAuthTables1795698974878,
            UsersAddChatJoinedAt1796133655587,
        ],
    });
}
