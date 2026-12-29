import { SuccessCode } from '@shared/constants/api-codes';
import { JsonSerialized } from '@shared/types/json-serialized';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UserDeletedResponseV1 } from 'src/user/interfaces/user';

const deleteAdminUserResponseSchemaV1 = z.object({
  status: z.literal('success'),
  code: z.literal(SuccessCode.USER_DELETED),
});

export class DeleteAdminUserResponseDtoV1
  extends createZodDto(deleteAdminUserResponseSchemaV1)
  implements JsonSerialized<UserDeletedResponseV1> {}
