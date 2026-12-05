import { Module } from '@nestjs/common';
import { DatabaseModule } from '@database/database.module';
import { ReportControllerV1 } from 'src/report/controllers/v1/report.controller';
import { ReportMapperV1 } from 'src/report/mappers/v1/report.mapper';
import { ReportServiceV1 } from 'src/report/services/v1/report.service';

@Module({
  imports: [DatabaseModule],
  controllers: [ReportControllerV1],
  providers: [ReportServiceV1, ReportMapperV1],
})
export class ReportModule {}
