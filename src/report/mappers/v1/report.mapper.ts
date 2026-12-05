import { Injectable } from '@nestjs/common';
import { SuccessCode } from '@shared/constants/api-codes';
import {
  UserReportResponseV1,
  UserReportV1,
} from 'src/report/interfaces/report';

@Injectable()
export class ReportMapperV1 {
  toUserReportCreatedResponse(userReport: UserReportV1): UserReportResponseV1 {
    return {
      status: 'success',
      code: SuccessCode.USER_REPORT_CREATED,
      data: userReport,
    };
  }
}
