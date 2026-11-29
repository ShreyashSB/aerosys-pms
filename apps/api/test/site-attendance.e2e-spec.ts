import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { todayIST } from '../src/common/dates.js';
import { signIn, type Api } from './helpers.js';

/** The attendance tracker page: one mark per person per day, with site and in/out times. */
describe('Attendance tracker (e2e)', () => {
  let app: INestApplication;
  let api: Api;
  let accounts: Api;
  let engineer: Api;
  const run = Date.now().toString(36);
  let ravi: string;
  let sunil: string;
  let projectId: string;
  // A day of its own for each run, so reruns against the same database don't see earlier runs' marks.
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const base = new Date(Date.UTC(2020, 0, 1) + Math.floor(Math.random() * 1500) * 86400_000);
  const day = iso(base);
  const nextDay = iso(new Date(base.getTime() + 86400_000));
  const monthEnd = iso(new Date(base.getTime() + 20 * 86400_000));

  const employee = async (name: string) =>
    (
      await api()
        .post('/api/employees')
        .send({ name, email: `${name.toLowerCase().replace(/\s/g, '.')}.${run}@aerosyshvac.in`, department: 'Engineering', designation: 'Technician', dailyCost: 1800, joiningDate: '2020-01-01' })
        .expect(201)
    ).body.id as string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    let pmId: string;
    ({ api, employeeId: pmId } = await signIn(app, 'management'));
    ({ api: accounts } = await signIn(app, 'accounts'));
    ({ api: engineer } = await signIn(app, 'site_engineer'));
    ravi = await employee(`Ravi Att ${run}`);
    sunil = await employee(`Sunil Att ${run}`);
    projectId = (
      await api()
        .post('/api/projects')
        .send({ name: `Attendance site ${run}`, clientName: `Client ${run}`, site: `Site ${run}`, projectType: 'Commissioning', managerId: pmId, contractValue: 500000, estimatedCost: 400000, allottedManDays: 50, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active' })
        .expect(201)
    ).body.id as string;
  });

  afterAll(async () => {
    await app.close();
  });

  const list = async (who: Api, query: Record<string, string>) => (await who().get('/api/site-attendance').query(query).expect(200)).body as Array<Record<string, unknown>>;

  it('saves a back-dated day with site and times, and an absent person without them', async () => {
    const res = await accounts()
      .put(`/api/site-attendance/${day}`)
      .send({
        marks: [
          { employeeId: ravi, status: 'present', projectId, inTime: '09:00', outTime: '18:30' },
          { employeeId: sunil, status: 'absent', otherSite: 'Head office', inTime: '09:00' },
        ],
      })
      .expect(200);
    const mine = (res.body as Array<Record<string, unknown>>).filter((r) => r.employeeId === ravi || r.employeeId === sunil);
    expect(mine).toHaveLength(2);
    expect(mine.find((r) => r.employeeId === ravi)).toMatchObject({ status: 'present', projectId, inTime: '09:00', outTime: '18:30', date: day });
    expect(mine.find((r) => r.employeeId === sunil)).toMatchObject({ status: 'absent', projectId: null, otherSite: '', inTime: null });
  });

  it('edits a mark instead of adding a second one, and can clear it', async () => {
    await api()
      .put(`/api/site-attendance/${day}`)
      .send({ marks: [{ employeeId: ravi, status: 'present', otherSite: 'Store', inTime: '10:00', outTime: '17:00' }], clear: [sunil] })
      .expect(200);
    const rows = await list(api, { from: day, to: day, employeeId: ravi });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ projectId: null, otherSite: 'Store', inTime: '10:00' });
    expect(await list(api, { from: day, to: day, employeeId: sunil })).toHaveLength(0);
  });

  it('filters by site and date range', async () => {
    await api().put(`/api/site-attendance/${nextDay}`).send({ marks: [{ employeeId: ravi, status: 'present', projectId }] }).expect(200);
    const atSite = await list(api, { from: day, to: monthEnd, projectId });
    expect(atSite.map((r) => r.date)).toEqual([nextDay]);
    expect(await list(api, { from: iso(new Date(base.getTime() + 2 * 86400_000)), to: monthEnd, employeeId: ravi })).toHaveLength(0);
  });

  it('refuses bad input: out before in, future dates, site and other place together', async () => {
    await api().put(`/api/site-attendance/${day}`).send({ marks: [{ employeeId: ravi, status: 'present', inTime: '18:00', outTime: '09:00' }] }).expect(400);
    await api().put(`/api/site-attendance/${day}`).send({ marks: [{ employeeId: ravi, status: 'present', projectId, otherSite: 'Store' }] }).expect(400);
    await api().put(`/api/site-attendance/${day}`).send({ marks: [{ employeeId: ravi, status: 'late' }] }).expect(400);
    const future = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
    expect(future > todayIST()).toBe(true);
    await api().put(`/api/site-attendance/${future}`).send({ marks: [{ employeeId: ravi, status: 'present' }] }).expect(400);
    await api().get('/api/site-attendance').query({ from: nextDay, to: day }).expect(400);
  });

  it('is closed to roles without the page', async () => {
    await engineer().get('/api/site-attendance').query({ from: day, to: day }).expect(403);
    await engineer().put(`/api/site-attendance/${day}`).send({ marks: [] }).expect(403);
  });

  it('shows each saved day in the change history, person by person', async () => {
    const { entries } = (await api().get('/api/history').query({ entity: 'site_attendance', entityId: day }).expect(200)).body as {
      entries: Array<{ action: string; changes: Array<{ field: string; from: unknown; to: unknown }> }>;
    };
    expect(entries.length).toBeGreaterThanOrEqual(2);
    const first = entries[entries.length - 1];
    expect(first.action).toBe('create');
    const raviLine = first.changes.find((c) => c.field === `Attendance · Ravi Att ${run}`);
    expect(raviLine?.to).toBe(`Present · ${(await api().get(`/api/projects/${projectId}`).expect(200)).body.code} · 09:00–18:30`);
    const edit = entries[entries.length - 2];
    expect(edit.changes.find((c) => c.field === `Attendance · Sunil Att ${run}`)).toMatchObject({ from: 'Absent', to: null });
  });
});
