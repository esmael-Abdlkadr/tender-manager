import {
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { maxUploadBytes, maxUploadsPerVisitor, type Upload } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { type PdfFile, PdfFilePipe } from './pdf-file.pipe.js';
import { UploadsService } from './uploads.service.js';

@Controller('uploads')
@UseGuards(VisitorGuard)
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Get()
  list(@CurrentVisitorId() visitorId: VisitorId): Promise<Upload[]> {
    return this.uploads.list(visitorId);
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      defParamCharset: 'utf8',
      limits: { fileSize: maxUploadBytes, files: 1 },
    }),
  )
  async create(
    @CurrentVisitorId() visitorId: VisitorId,
    @UploadedFile(PdfFilePipe) file: PdfFile,
  ): Promise<Upload> {
    const result = await this.uploads.save(visitorId, file);
    switch (result.kind) {
      case 'saved':
        return result.upload;
      case 'limitReached':
        throw new ConflictException(`You can keep ${String(maxUploadsPerVisitor)} files at a time`);
      case 'visitorNotFound':
        throw new UnauthorizedException('Start a visit first');
    }
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) uploadId: string,
  ): Promise<void> {
    if (!(await this.uploads.remove(visitorId, uploadId))) {
      throw new NotFoundException('This file does not exist');
    }
  }
}
