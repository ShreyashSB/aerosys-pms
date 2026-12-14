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

  it('saves a future project\'s planning details for Admin and Lead, and shows them to everyone who sees the project', async () => {
    const body = { stage: 'tender', comment: 'Client meeting next week', needEngineers: 3, needTechnicians: 2, needInstruments: 1, budgetChecked: true, scopeChecked: false };
    await lead().put(`/api/project-plans/${projectId}`).send(body).expect(200);
    await hr().put(`/api/project-plans/${projectId}`).send(body).expect(403);
    await admin().put(`/api/project-plans/${projectId}`).send({ ...body, stage: 'maybe' }).expect(400);
    await admin().put(`/api/project-plans/${projectId}`).send({ ...body, needEngineers: -1 }).expect(400);
    const saved = (await admin().put(`/api/project-plans/${projectId}`).send({ ...body, stage: 'confirmed' }).expect(200)).body;
    expect(saved.stage).toBe('confirmed');
    const mine = (await siteLead().get('/api/project-plans').expect(200)).body as Array<{ projectId: string; comment: string }>;
    expect(mine.find((p) => p.projectId === projectId)?.comment).toBe('Client meeting next week');
    const history = (await admin().get('/api/history').query({ entity: 'project_plan' }).expect(200)).body.entries as Array<{ entityId: string }>;
    expect(history.some((h) => h.entityId === projectId)).toBe(true);
  });

  it('saves a week plan on Mondays only, replaces and clears people, and keeps it in the history', async () => {
    // A Monday of its own for each run.
    const monday = (() => {
      const d = new Date(base.getTime());
      d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7));
      return iso(d);
    })();
    const tuesday = iso(new Date(new Date(`${monday}T00:00:00Z`).getTime() + 86400_000));
    await admin().put(`/api/week-plans/${tuesday}`).send({ entries: [] }).expect(400);
    await hr().put(`/api/week-plans/${monday}`).send({ entries: [] }).expect(403);
    await admin().put(`/api/week-plans/${monday}`).send({ entries: [{ employeeId: tech }] }).expect(400);
    const first = (
      await lead()
        .put(`/api/week-plans/${monday}`)
        .send({ entries: [{ employeeId: tech, projectId }, { employeeId: siteLeadId, otherSite: 'Head office' }] })
        .expect(200)
    ).body as Array<{ employeeId: string; projectId: string | null; otherSite: string }>;
    expect(first).toHaveLength(2);
    const after = (
      await admin()
        .put(`/api/week-plans/${monday}`)
        .send({ entries: [{ employeeId: siteLeadId, projectId }], clear: [tech] })
        .expect(200)
    ).body as Array<{ employeeId: string; projectId: string | null; otherSite: string }>;
    expect(after).toEqual([expect.objectContaining({ employeeId: siteLeadId, projectId, otherSite: '' })]);
    const seen = (await siteLead().get('/api/week-plans').query({ from: monday, to: monday }).expect(200)).body as unknown[];
    expect(seen).toHaveLength(1);
    const history = (await admin().get('/api/history').query({ entity: 'week_plan' }).expect(200)).body.entries as Array<{ entityId: string }>;
    expect(history.some((h) => h.entityId === monday)).toBe(true);
  });
});
