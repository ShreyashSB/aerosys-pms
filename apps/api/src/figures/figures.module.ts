import { Module } from '@nestjs/common';
import { BillsModule } from '../bills/bills.module.js';
import { BoqModule } from '../boq/boq.module.js';
import { DailyLogsModule } from '../daily-logs/daily-logs.module.js';
import { EmployeesModule } from '../employees/employees.module.js';
import { ExpensesModule } from '../expenses/expenses.module.js';
import { InstrumentsModule } from '../instruments/instruments.module.js';
import { ProjectCostsModule } from '../project-costs/project-costs.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { FiguresController } from './figures.controller.js';
import { FiguresService } from './figures.service.js';

@Module({
  imports: [ProjectsModule, EmployeesModule, ExpensesModule, InstrumentsModule, ProjectCostsModule, BillsModule, BoqModule, DailyLogsModule, SettingsModule],
  controllers: [FiguresController],
  providers: [FiguresService],
})
export class FiguresModule {}
