import { Module } from '@nestjs/common';
import { SiteAttendanceController } from './site-attendance.controller.js';
import { SiteAttendanceService } from './site-attendance.service.js';

@Module({
  controllers: [SiteAttendanceController],
  providers: [SiteAttendanceService],
})
export class SiteAttendanceModule {}
