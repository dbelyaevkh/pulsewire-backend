import { Controller, Get, UseFilters } from '@nestjs/common';
import {
    HealthCheck,
    HealthCheckService,
    TypeOrmHealthIndicator,
    MongooseHealthIndicator,
} from '@nestjs/terminus';
import { SkipResponseWrap } from '../../common/decorators/skip-response-wrap.decorator.js';
import { HealthExceptionFilter } from './filters/health-exception.filter.js';
import { PublicApi } from '../auth/decorators/public.decorator.js';

@Controller('health')
@PublicApi()
@SkipResponseWrap()
export class HealthController {
    constructor(
        private readonly health: HealthCheckService,
        private readonly postgres: TypeOrmHealthIndicator,
        private readonly mongoose: MongooseHealthIndicator,
    ) {}

    @Get()
    @HealthCheck()
    @UseFilters(HealthExceptionFilter)
    check() {
        return this.health.check([
            () => this.postgres.pingCheck('postgres').withTimeout('1s'),
            () => this.mongoose.pingCheck('mongoose').withTimeout('1s'),
        ]);
    }
}
