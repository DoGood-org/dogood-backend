import { Module } from '@nestjs/common';
import { DatabaseModule } from '@database/database.module';
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import { AdminReportControllerV1 } from 'src/report/controllers/v1/admin-report.controller';
import { ReportControllerV1 } from 'src/report/controllers/v1/report.controller';
import { ReportMapperV1 } from 'src/report/mappers/v1/report.mapper';
import { AdminReportServiceV1 } from 'src/report/services/v1/admin-report.service';
import { ReportServiceV1 } from 'src/report/services/v1/report.service';
import { AdminUserReportsControllerV1 } from 'src/report/controllers/v1/admin-user-reports.controller';
import { UserModule } from 'src/user/user.module';

@Module({
  imports: [DatabaseModule, UserModule],
  controllers: [
    ReportControllerV1,
    AdminReportControllerV1,
    AdminUserReportsControllerV1,
  ],
  providers: [
    ReportServiceV1,
    AdminReportServiceV1,
    ReportMapperV1,
    SiteModeratorV1Guard,
  ],
})
export class ReportModule {}
