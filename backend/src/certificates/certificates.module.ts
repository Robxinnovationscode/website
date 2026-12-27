import { Module } from '@nestjs/common';
import { CertificatesStoreService } from './certificates-store.service';
import { CertificatesService } from './certificates.service';
import { CertificatesController } from './certificates.controller';

@Module({
  controllers: [CertificatesController],
  providers: [CertificatesStoreService, CertificatesService],
  exports: [CertificatesService],
})
export class CertificatesModule {}
