import { Module } from '@nestjs/common';
import { DatabaseModule } from '@database/database.module';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE, APP_GUARD } from '@nestjs/core';
import { ZodValidationPipe } from 'nestjs-zod';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from 'src/auth/auth.module';
import { UserModule } from 'src/user/user.module';
import { NotificationModule } from 'src/notification/notification.module';
import { I18nModule } from 'src/i18n/i18n.module';
import { LocationModule } from 'src/location/location.module';
import { HostModule } from 'src/host/host.module';
import { TaskModule } from 'src/task/task.module';
import { TASK_CREATE_THROTTLER_V1 } from 'src/task/interfaces/task';
import { OrganizationModule } from 'src/organization/organization.module';
import { SupportModule } from 'src/support/support.module';
import { ReviewModule } from 'src/review/review.module';
import { ChatModule } from 'src/chat/chat.module';
import { PostModule } from 'src/post/post.module';
import { HealthModule } from 'src/health/health.module';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { ReportModule } from 'src/report/report.module';
import { AuthGuard } from '@shared/guards/auth.guard';
import { SharedModule } from '@shared/shared.module';

@Module({
  imports: [
    DatabaseModule,
    SharedModule,
    I18nModule,
    AuthModule,
    UserModule,
    NotificationModule,
    LocationModule,
    HostModule,
    TaskModule,
    OrganizationModule,
    SupportModule,
    ReviewModule,
    ChatModule,
    PostModule,
    HealthModule,
    RealtimeModule,
    ReportModule,
    // NOTE: no global `ThrottlerGuard`; each throttler here is applied only by its own guard on its routes.
    ThrottlerModule.forRoot([TASK_CREATE_THROTTLER_V1]),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local', '.env.development', '.env.test'],
    }),
  ],
  controllers: [],
  providers: [
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}
