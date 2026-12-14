import { Injectable, NotFoundException } from '@nestjs/common';
import type { ReadScope } from '../auth/read-scope.js';
import { can } from '../auth/permissions.js';
import { BillsService } from '../bills/bills.service.js';
import { BoqService } from '../boq/boq.service.js';
import { todayIST } from '../common/dates.js';
import { DailyLogsService } from '../daily-logs/daily-logs.service.js';
import { EmployeesService } from '../employees/employees.service.js';
import { DEFAULT_SETTINGS } from '../engine/assumptions.js';
import { computeFigures, projectSeries, shapeSeries, type Figures, type SeriesPoint } from '../engine/figures.js';
import type { AppSettings, Project } from '../engine/models.js';
import { buildIndex, type PerformanceIndex } from '../engine/performance.js';
import { ExpensesService } from '../expenses/expenses.service.js';
import { InstrumentsService } from '../instruments/instruments.service.js';
import { ProjectCostsService } from '../project-costs/project-costs.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { SettingsService } from '../settings/settings.service.js';

/**
 * Works out project figures on the server, from every record, and hands each
 * person only what their role may see (engine/figures.ts). This is what keeps
 * cost lines, rates and bills off the screens of roles that may only see
 * totals or percentages: they never download the rows behind the numbers.
 */
@Injectable()
export class FiguresService {
  constructor(
    private readonly projects: ProjectsService,
    private readonly employees: EmployeesService,
    private readonly expenses: ExpensesService,
    private readonly instruments: InstrumentsService,
    private readonly costs: ProjectCostsService,
    private readonly bills: BillsService,
    private readonly boq: BoqService,
    private readonly logs: DailyLogsService,
    private readonly settings: SettingsService,
  ) {}

  /** Everything the engine needs, unfiltered. JSON round trip: the engine expects what the web app receives. */
  private async load(): Promise<{ projects: Project[]; index: PerformanceIndex; settings: AppSettings }> {
    const [projects, employees, expenses, instruments, deployments, projectCosts, bills, boqItems, boqExecutions, dailyLogs, settings] = await Promise.all([
      this.projects.list(),
      this.employees.list(),
      this.expenses.list({}),
      this.instruments.list(),
      this.instruments.listDeployments({}),
      this.costs.list(),
      this.bills.list(),
      this.boq.listItems(),
      this.boq.listExecutions(),
      this.logs.list(),
      this.settings.get(),
    ]);
    const data = JSON.parse(JSON.stringify({ projects, employees, expenses, instruments, projectInstruments: deployments, projectCosts, bills, boqItems, boqExecutions, dailyLogs }));
    return { projects: data.projects, index: buildIndex(data), settings: { ...DEFAULT_SETTINGS, ...JSON.parse(JSON.stringify(settings)) } };
  }

  async figures(scope: ReadScope): Promise<Figures> {
    const { projects, index, settings } = await this.load();
    return computeFigures(scope.filterProjects(projects), index, settings, {
      level: scope.level,
      shares: can(scope.user.role, 'manpower.share'),
      today: todayIST(),
      budgets: can(scope.user.role, 'budget.view'),
    });
  }

  async series(scope: ReadScope, projectId: string): Promise<SeriesPoint[]> {
    scope.assertSees(projectId);
    const { projects, index, settings } = await this.load();
    const project = projects.find((p) => p.id === projectId);
    if (!project) throw new NotFoundException('Project not found');
    return shapeSeries(projectSeries(project, index, settings, todayIST()), scope.level);
  }
}
