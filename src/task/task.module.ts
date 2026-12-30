import { Module } from '@nestjs/common';
import { DatabaseModule } from '@database/database.module';
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import { HostModule } from 'src/host/host.module';
import { LocationModule } from 'src/location/location.module';
import { NotificationModule } from 'src/notification/notification.module';
import { OrganizationModule } from 'src/organization/organization.module';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { AdminTaskControllerV1 } from 'src/task/controllers/v1/admin-task.controller';
import { TaskControllerV1 } from 'src/task/controllers/v1/task.controller';
import { TaskControllerV2 } from 'src/task/controllers/v2/task.controller';
import { TaskGatewayV1 } from 'src/task/gateways/v1/task.gateway';
import { TaskCreateThrottlerV1Guard } from 'src/task/guards/task-create-throttler-v1.guard';
import { TaskModifyV1Guard } from 'src/task/guards/task-modify-v1.guard';
import { TaskModifyV2Guard } from 'src/task/guards/task-modify-v2.guard';
import { TaskStatusV1Guard } from 'src/task/guards/task-status-v1.guard';
import { TaskStatusV2Guard } from 'src/task/guards/task-status-v2.guard';
import { AdminTaskMapperV1 } from 'src/task/mappers/v1/admin-task.mapper';
import { TaskMapperV1 } from 'src/task/mappers/v1/task.mapper';
import { TaskMapperV2 } from 'src/task/mappers/v2/task.mapper';
import { TaskAccessService } from 'src/task/services/task-access.service';
import { TaskGeoSearchService } from 'src/task/services/task-geo-search.service';
import { TaskNotificationService } from 'src/task/services/task-notification.service';
import { AdminTaskServiceV1 } from 'src/task/services/v1/admin-task.service';
import { TaskServiceV1 } from 'src/task/services/v1/task.service';
import { TaskServiceV2 } from 'src/task/services/v2/task.service';
import { AdminUserTasksControllerV1 } from 'src/task/controllers/v1/admin-user-tasks.controller';
import { UserModule } from 'src/user/user.module';

@Module({
  imports: [
    DatabaseModule,
    HostModule,
    LocationModule,
    NotificationModule,
    OrganizationModule,
    RealtimeModule,
    UserModule,
  ],
  controllers: [
    TaskControllerV1,
    TaskControllerV2,
    AdminTaskControllerV1,
    AdminUserTasksControllerV1,
  ],
  providers: [
    TaskServiceV1,
    TaskServiceV2,
    TaskMapperV1,
    AdminTaskServiceV1,
    AdminTaskMapperV1,
    SiteModeratorV1Guard,
    TaskMapperV2,
    TaskAccessService,
    TaskGeoSearchService,
    TaskNotificationService,
    TaskGatewayV1,
    TaskCreateThrottlerV1Guard,
    TaskModifyV1Guard,
    TaskModifyV2Guard,
    TaskStatusV1Guard,
    TaskStatusV2Guard,
  ],
})
export class TaskModule {}
