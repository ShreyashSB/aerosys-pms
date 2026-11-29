import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { Audit } from '../audit/audit.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { isoDate } from '../common/dates.js';
import { DayInputSchema, ListQuerySchema, type DayInput, type ListQuery, type SiteAttendanceDto } from './site-attendance.dto.js';
import { SiteAttendanceService } from './site-attendance.service.js';

/**
 * The attendance tracker page. Separate from the attendance in daily logs:
 * nothing here changes man-days or costs.
 */
@Controller('site-attendance')
export class SiteAttendanceController {
  constructor(private readonly attendance: SiteAttendanceService) {}

  /** GET /api/site-attendance?from=…&to=…&employeeId=…&projectId=…&status=… */
  @Allow('attendance.track')
  @Get()
  list(@Query(new ZodValidationPipe(ListQuerySchema)) q: ListQuery): Promise<SiteAttendanceDto[]> {
    return this.attendance.list(q);
  }

  /** PUT /api/site-attendance/:date: save that day's marks. The history shows the whole day before and after. */
  @Allow('attendance.track')
  @Audit('site_attendance', { param: 'date' })
  @Put(':date')
  saveDay(
    @User() user: CurrentUser,
    @Param('date', new ZodValidationPipe(isoDate)) date: string,
    @Body(new ZodValidationPipe(DayInputSchema)) body: DayInput,
  ): Promise<SiteAttendanceDto[]> {
    return this.attendance.saveDay(date, body, user.employeeId);
  }
}
