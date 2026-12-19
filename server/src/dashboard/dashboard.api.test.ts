import 'reflect-metadata';
import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

describe('Dashboard API', () => {
  let app: INestApplication;
  const service = { getDashboard: vi.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [{ provide: DashboardService, useValue: service }],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalGuards({ canActivate: (context) => {
      const req = context.switchToHttp().getRequest();
      if (req.headers.authorization !== 'Bearer dashboard-user') throw new UnauthorizedException();
      req.user = { id: 7 };
      return true;
    } });
    await app.init();
  });
  beforeEach(() => vi.clearAllMocks());
  afterAll(async () => app.close());

  describe('GET /api/dashboard', () => {
    it('serializes one financial position and exactly six main Dashboard widgets for the authenticated user', async () => {
      const payload = { financialPosition: { overallWealth: 1200, cashBalance: 1000, portfolioValue: 200, profitLoss: null },
        responseContext: { currency: 'INR' },
        widgets: { financialWealthProgression: { historyQuality: 'partial', points: [] },
          cashAvailabilityOutlook: { cashAfterCommitments: -300 }, retirementWealth: { bucket: null, monthlyPlannedFunding: null },
          financialMovementSummary: { thisMonth: { income: null, count: 1 }, lastMonth: { income: 0, count: 0 }, all: { income: null, count: 1 } },
          accountOverview: { rows: [{ id: 1, name: 'Savings', balance: null, percentage: null }] },
          goalsOverview: { totalCount: 1, activeCount: 1, rows: [{ id: 2, current: null, progress: null }] } } };
      service.getDashboard.mockResolvedValue(payload);
      const response = await request(app.getHttpServer()).get('/api/dashboard').set('Authorization', 'Bearer dashboard-user').expect(200);
      expect(response.body).toEqual(payload);
      expect(service.getDashboard).toHaveBeenCalledExactlyOnceWith(7);
    });

    it('rejects unauthenticated reads before loading financial facts', async () => {
      await request(app.getHttpServer()).get('/api/dashboard').expect(401);
      expect(service.getDashboard).not.toHaveBeenCalled();
    });
  });
});
