import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { signIn, type Api } from './helpers.js';

/**
 * End-to-end tests: the real app against a real Postgres.
 * Needs DATABASE_URL pointing at a throwaway database (CI starts one);
 * test/global-setup.ts applies the migrations first.
 */
describe('API (e2e)', () => {
  let app: INestApplication;
  let api: Api;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    ({ api } = await signIn(app));
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health reports the database up, without signing in', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('POST /api/clients creates a client once, even if added twice', async () => {
    const name = `E2E Client ${Date.now()}`;
    const first = await api().post('/api/clients').send({ name }).expect(201);
    const again = await api()
      .post('/api/clients')
      .send({ name: name.toUpperCase() })
      .expect(201);
    expect(again.body.id).toBe(first.body.id);

    const list = await api().get('/api/clients').expect(200);
    expect(list.body.filter((c: { name: string }) => c.name === name)).toHaveLength(1);
  });

  it('POST /api/clients rejects a too-short name with 400', async () => {
    await api().post('/api/clients').send({ name: 'A' }).expect(400);
  });

  it('POST /api/employees takes the ID and status from the form, and refuses a used ID', async () => {
    const tag = Date.now().toString(36);
    const base = { name: 'E2E Person', department: 'Engineering', designation: 'Site Engineer', dailyCost: 2500, joiningDate: '2026-01-01' };
    const made = await api()
      .post('/api/employees')
      .send({ ...base, code: `E2E-${tag}`, status: 'on_leave', email: `a.${tag}@test.aerosyshvac.in` })
      .expect(201);
    expect(made.body).toMatchObject({ code: `E2E-${tag}`, status: 'on_leave' });

    const dup = await api()
      .post('/api/employees')
      .send({ ...base, code: `e2e-${tag}`, email: `b.${tag}@test.aerosyshvac.in` })
      .expect(409);
    expect(dup.body.message).toContain(`E2E-${tag} is already used`);

    // Older clients that send no ID still get the next number.
    const auto = await api()
      .post('/api/employees')
      .send({ ...base, email: `c.${tag}@test.aerosyshvac.in` })
      .expect(201);
    expect(auto.body.code).toMatch(/\d+$/);
    expect(auto.body.status).toBe('active');
  });

  it('saves a picked base city in its one agreed spelling, and confirms one on its own', async () => {
    const tag = Date.now().toString(36);
    const base = { name: 'E2E Base', department: 'Engineering', designation: 'Site Engineer', dailyCost: 2500, joiningDate: '2026-01-01' };
    const where = { baseCountry: 'India', baseState: 'Maharashtra' };

    // Another name for a listed city becomes the listed name.
    const listed = await api()
      .post('/api/employees')
      .send({ ...base, ...where, baseCity: 'bombay', email: `d.${tag}@test.aerosyshvac.in` })
      .expect(201);
    expect(listed.body).toMatchObject({ baseCity: 'Mumbai', baseLocation: 'Mumbai' });

    // A town added from the dropdown is reused with the first spelling.
    const town = `Talegaon ${tag}`;
    await api().post('/api/employees').send({ ...base, ...where, baseCity: town, email: `e.${tag}@test.aerosyshvac.in` }).expect(201);
    const again = await api()
      .post('/api/employees')
      .send({ ...base, ...where, baseCity: `  ${town.toUpperCase()} `, email: `f.${tag}@test.aerosyshvac.in` })
      .expect(201);
    expect(again.body.baseCity).toBe(town);

    // A state that isn't in the country is refused.
    await api().post('/api/employees').send({ ...base, baseCountry: 'India', baseState: 'Atlantis', baseCity: 'Pune', email: `g.${tag}@test.aerosyshvac.in` }).expect(400);

    // An older employee with free text only keeps it until a city is confirmed.
    const old = await api().post('/api/employees').send({ ...base, baseLocation: 'Pune HO', email: `h.${tag}@test.aerosyshvac.in` }).expect(201);
    expect(old.body).toMatchObject({ baseCity: null, baseLocation: 'Pune HO' });
    const fixed = await api().patch(`/api/employees/${old.body.id}/base-location`).send({ ...where, baseCity: 'Pune' }).expect(200);
    expect(fixed.body).toMatchObject({ baseCountry: 'India', baseState: 'Maharashtra', baseCity: 'Pune', baseLocation: 'Pune' });
  });
});
