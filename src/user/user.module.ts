import { Module } from '@nestjs/common';
import { DatabaseModule } from '@database/database.module';
import { LocationModule } from 'src/location/location.module';
import { AdminUserBanControllerV1 } from 'src/user/controllers/v1/admin-user-ban.controller';
import { AdminUserControllerV1 } from 'src/user/controllers/v1/admin-user.controller';
import { UserControllerV1 } from 'src/user/controllers/v1/user.controller';
import { UserMapperV1 } from 'src/user/mappers/v1/user.mapper';
import { AdminUserBanServiceV1 } from 'src/user/services/v1/admin-user-ban.service';
import { AdminUserServiceV1 } from 'src/user/services/v1/admin-user.service';
import { UserServiceV1 } from 'src/user/services/v1/user.service';

@Module({
  imports: [DatabaseModule, LocationModule],
  controllers: [
    UserControllerV1,
    AdminUserControllerV1,
    AdminUserBanControllerV1,
  ],
  providers: [
    UserServiceV1,
    AdminUserServiceV1,
    AdminUserBanServiceV1,
    UserMapperV1,
  ],
  exports: [UserServiceV1, AdminUserServiceV1],
})
export class UserModule {}
