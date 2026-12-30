import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiQuery } from '@nestjs/swagger';
import { AuthV1 } from '@shared/decorators/auth-v1.decorator';
import { SiteModeratorV1Guard } from '@shared/guards/site-moderator-v1.guard';
import { AdminOrganizationsResponseV1 } from 'src/organization/interfaces/organization';
import { AdminOrganizationServiceV1 } from 'src/organization/services/v1/admin-organization.service';
import { GetAdminOrganizationsResponseDtoV1 } from 'src/organization/dtos/responses/v1/get-admin-organizations-response.dto';

@AuthV1()
@Controller({ path: 'admin/organizations', version: '1' })
export class AdminOrganizationControllerV1 {
  constructor(
    private readonly adminOrganizationService: AdminOrganizationServiceV1,
  ) {}

  // NOTE: the query is read raw, not through a zod DTO — legacy turns garbage into defaults, never a 400.
  @Get()
  @UseGuards(SiteModeratorV1Guard)
  @HttpCode(HttpStatus.OK)
  @ApiQuery({ name: 'page', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiOkResponse({ type: GetAdminOrganizationsResponseDtoV1 })
  async getOrganizationsForAdmin(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('search') search: unknown,
  ): Promise<AdminOrganizationsResponseV1> {
    return await this.adminOrganizationService.getOrganizationsForAdmin({
      page,
      limit,
      search,
    });
  }
}
