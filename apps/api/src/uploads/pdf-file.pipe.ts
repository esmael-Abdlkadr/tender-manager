import { Injectable, type PipeTransform, UnsupportedMediaTypeException } from '@nestjs/common';

export type PdfFile = { fileName: string; content: Buffer };

const pdfSignature = Buffer.from('%PDF-');

@Injectable()
export class PdfFilePipe implements PipeTransform<Express.Multer.File | undefined, PdfFile> {
  transform(file: Express.Multer.File | undefined): PdfFile {
    if (!file?.buffer.subarray(0, pdfSignature.length).equals(pdfSignature)) {
      throw new UnsupportedMediaTypeException('Send one PDF file');
    }
    return { fileName: file.originalname, content: file.buffer };
  }
}
