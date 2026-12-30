import { UserReportReason } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CreateUserReportDataV1 } from 'src/report/interfaces/report';

const createUserReportRequestSchemaV1 = z.object({
  targetUserId: z
    .uuid()
    .describe(
      'Id of the user being reported. Must be an active account: not deleted, not under a ban in force, not yourself.',
    ),
  reason: z
    .enum(UserReportReason)
    .describe(
      '`ADULT_CONTENT_PHOTO` — 18+ photo; `INAPPROPRIATE_NICKNAME` — unacceptable nickname; ' +
        '`PROFANE_DESCRIPTION` — profanity in the profile description; ' +
        '`FAKE_IDENTITY` — fake identity or impersonation; ' +
        '`UNDERAGE_OR_COMPROMISED_ACCOUNT` — underage user or compromised account; ' +
        '`FRAUD_SCAM_OR_PHISHING` — fraud, scams or phishing; ' +
        '`SPAM` — spam or unwanted promotion; ' +
        '`HARASSMENT_OR_THREATS` — harassment, bullying or threats; ' +
        '`HATE_SPEECH_OR_DISCRIMINATION` — hate speech or discrimination; ' +
        '`INAPPROPRIATE_CONTENT` — inappropriate, sexual or violent content; ' +
        '`ILLEGAL_ACTIVITY` — illegal activity, exploitation or safety concerns; ' +
        '`PRIVACY_OR_IP_VIOLATION` — privacy or intellectual property violations; ' +
        '`OTHER` — other violation or concern.',
    ),
});

export class CreateUserReportRequestDtoV1
  extends createZodDto(createUserReportRequestSchemaV1)
  implements CreateUserReportDataV1 {}
