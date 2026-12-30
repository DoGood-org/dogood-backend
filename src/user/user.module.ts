import { Module } from '@nestjs/common';
import { DatabaseModule } from '@database/database.module';
import { LocationModule } from 'src/location/location.module';
import { AdminUserControllerV1 } from 'src/user/controllers/v1/admin-user.controller';
import { UserControllerV1 } from 'src/user/controllers/v1/user.controller';
import { UserMapperV1 } from 'src/user/mappers/v1/user.mapper';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';
import { UserServiceV1 } from 'src/user/services/v1/user.service';

@Module({
  imports: [DatabaseModule, LocationModule],
  controllers: [UserControllerV1, AdminUserControllerV1],
  providers: [UserServiceV1, AdminUserServiceV1, UserMapperV1],
  exports: [UserServiceV1, AdminUserServiceV1],
})
export class UserModule {}
