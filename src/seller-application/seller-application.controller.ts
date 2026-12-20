/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable prettier/prettier */
/* eslint-disable @typescript-eslint/no-unsafe-return */
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
 
} from '@nestjs/platform-express';

import { memoryStorage } from 'multer';
import { Express } from 'express';
import { Request } from 'express';

import { SellerApplicationService } from './seller-application.service';
import { CreateSellerApplicationDto } from './dto/create-seller-application.dto';

import { JwtAuthGuard } from 'src/auth/guards/jwt-guard';
import { RolesGuard } from 'src/common/guards/role.guard';
import { Roles } from 'src/common/decorators/roles.decorators';
import { UserRole } from 'src/common/enums/user-role.enum';

@Controller('seller-applications')
export class SellerApplicationController {
  constructor(
    private readonly sellerApplicationService: SellerApplicationService,
  ) {}

  // Customer submits seller application
  @UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@Post()
@UseInterceptors(
  FileFieldsInterceptor(
    [
      { name: 'logo', maxCount: 1 },
      { name: 'coverImage', maxCount: 1 },
    ],
    {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
    },
  ),
)
create(
  @Body() dto: CreateSellerApplicationDto,
  @UploadedFiles()
  files: {
    logo?: Express.Multer.File[];
    coverImage?: Express.Multer.File[];
  },
  @Req() req: Request,
) {
  const user = req.user as any;

  return this.sellerApplicationService.createApplication(
    dto,
    user.sub,
    {
      logo: files?.logo?.[0],
      coverImage: files?.coverImage?.[0],
    },
  );
}
  // Admin views all applications
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get()
  findAll() {
    return this.sellerApplicationService.findAllApplications();
  }

  // Admin approves application
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch(':id/approve')
  approve(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.sellerApplicationService.approveApplication(id);
  }

  // Admin rejects application
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch(':id/reject')
  reject(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.sellerApplicationService.rejectApplication(id);
  }
}