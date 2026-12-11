import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { User, type CurrentUser } from '../auth/current-user.js';
import { ReadScopeService } from '../auth/read-scope.js';
import type { Figures, SeriesPoint } from '../engine/figures.js';
import { FiguresService } from './figures.service.js';

@Controller()
export class FiguresController {
  constructor(
    private readonly figures: FiguresService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/figures: progress, man-days, money and health per visible project, cut to the role. */
  @Get('figures')
  async list(@User() user: CurrentUser): Promise<Figures> {
    return this.figures.figures(await this.scopes.for(user));
  }

  /** GET /api/projects/:id/series: the project's weekly trend points, cut to the role. */
  @Get('projects/:id/series')
  async series(@User() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string): Promise<SeriesPoint[]> {
    return this.figures.series(await this.scopes.for(user), id);
  }
}
