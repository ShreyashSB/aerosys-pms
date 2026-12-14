import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { signIn, type Api } from './helpers.js';

/** The planning page's server side: leave records, the engineer / technician column, and budget left by role. */
describe('Planning (e2e)', () => {
  let app: INestApplication;
  let admin: Api;
  let lead: Api;
  let hr: Api;
  let accounts: Api;
  let siteLead: Api;
  let siteLeadId: string;
  let tech: string;
  let projectId: string;
  const run = Date.now().toString(36);
  // A stretch of days of its own for each run, so reruns against the same database don't see earlier leave.
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const base = new Date(Date.UTC(2021, 0, 1) + Math.floor(Math.random() * 1500) * 86400_000);
  const day = (n: number) => iso(new Date(base.getTime() + n * 86400_000));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    let adminId: string;
    ({ api: admin, employeeId: adminId } = await signIn(app, 'management'));
    ({ api: lead } = await signIn(app, 'project_manager'));
    ({ api: hr } = await signIn(app, 'hr'));
    ({ api: accounts } = await signIn(app, 'accounts'));
    ({ api: siteLead, employeeId: siteLeadId } = await signIn(app, 'site_engineer'));
    tech = (
      await admin()
        .post('/api/employees')
        .send({ name: `Tech Plan ${run}`, email: `tech.plan.${run}@aerosyshvac.in`, department: 'Service', designation: 'HVAC Technician', dailyCost: 1800, joiningDate: '2020-01-01', isSiteEngineer: true, workType: 'technician' })
        .expect(201)
    ).body.id as string;
    projectId = (
      await admin()
        .post('/api/projects')
        .send({ name: `Planning site ${run}`, clientName: `Client ${run}`, site: `Site ${run}`, projectType: 'Commissioning', managerId: adminId, contractValue: 500000, estimatedCost: 400000, allottedExpenses: 60000, allottedManDays: 50, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active' })
        .expect(201)
    ).body.id as string;
    await admin().post(`/api/projects/${projectId}/assignments`).send({ employeeId: siteLeadId, role: 'Site Engineer', allocation: 100, startDate: '2026-01-01' }).expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps the engineer / technician column, and clears it for office staff', async () => {
    const got = (await admin().get(`/api/employees/${tech}`).expect(200)).body;
    expect(got.workType).toBe('technician');
    const cleared = (
      await admin()
        .put(`/api/employees/${tech}`)
        .send({ name: got.name, email: got.email, department: 'Admin', designation: 'Store keeper', dailyCost: 1800, joiningDate: '2020-01-01', workType: null })
        .expect(200)
    ).body;
    expect(cleared.workType).toBeNull();
    await admin().put(`/api/employees/${tech}`).send({ name: got.name, email: got.email, department: 'Service', designation: 'HVAC Technician', dailyCost: 1800, joiningDate: '2020-01-01', workType: 'technician' }).expect(200);
    await admin().put(`/api/employees/${tech}`).send({ name: got.name, email: got.email, department: 'Service', designation: 'HVAC Technician', dailyCost: 1800, joiningDate: '2020-01-01', workType: 'helper' }).expect(400);
  });

  it('records leave for Admin, Lead and HR, lists what overlaps a range, and keeps it in the history', async () => {
    const a = (await hr().post('/api/leaves').send({ employeeId: tech, fromDate: day(2), toDate: day(4), note: 'Planned leave' }).expect(201)).body;
    await lead().post('/api/leaves').send({ employeeId: tech, fromDate: day(10), toDate: day(10) }).expect(201);
    await accounts().post('/api/leaves').send({ employeeId: tech, fromDate: day(1), toDate: day(1) }).expect(403);
    await siteLead().post('/api/leaves').send({ employeeId: tech, fromDate: day(1), toDate: day(1) }).expect(403);
    await admin().post('/api/leaves').send({ employeeId: tech, fromDate: day(5), toDate: day(3) }).expect(400);

    const inRange = (await accounts().get('/api/leaves').query({ from: day(4), to: day(9) }).expect(200)).body as Array<{ id: string; note: string }>;
    expect(inRange.map((l) => l.id)).toEqual([a.id]);
    expect(inRange[0]!.note).toBe('Planned leave');

    const history = (await admin().get('/api/history').query({ entity: 'leave' }).expect(200)).body;
    const rows = history.entries as Array<{ entityId: string; action: string }>;
    expect(rows.some((r) => r.entityId === a.id && r.action === 'create')).toBe(true);

    await admin().delete(`/api/leaves/${a.id}`).expect(204);
    await admin().delete(`/api/leaves/${a.id}`).expect(404);
  });

  it('shows a Site Lead only the leave of people around their own projects', async () => {
    await admin().post('/api/leaves').send({ employeeId: siteLeadId, fromDate: day(20), toDate: day(21) }).expect(201);
    const mine = (await siteLead().get('/api/leaves').query({ from: day(0), to: day(30) }).expect(200)).body as Array<{ employeeId: string }>;
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((l) => l.employeeId !== tech)).toBe(true);
  });

  it('gives the expense budget left to Admin, Lead and Site Lead, but not to HR or Accounts', async () => {
    const budgetOf = async (who: Api) => ((await who().get('/api/figures').expect(200)).body.budgets as Record<string, { budget: number; left: number; spent: number }> | null)?.[projectId];
    expect((await budgetOf(admin))?.budget).toBe(60000);
    expect((await budgetOf(lead))?.budget).toBe(60000);
    const site = await budgetOf(siteLead);
    expect(site?.budget).toBe(60000);
    expect(site!.left).toBe(60000 - site!.spent);
    expect(await budgetOf(hr)).toBeUndefined();
    expect(await budgetOf(accounts)).toBeUndefined();
  });
});
