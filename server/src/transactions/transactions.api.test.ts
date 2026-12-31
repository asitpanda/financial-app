import 'reflect-metadata';
import { INestApplication, ValidationPipe, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalExceptionFilter } from '../common/errors/global-exception.filter';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';

const transactionsService = {
  create: vi.fn(),
  recordContribution: vi.fn(),
  recordWithdrawal: vi.fn(),
  findPage: vi.fn(),
  getReporting: vi.fn(),
  findByDateRange: vi.fn(),
  findOne: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
};

describe('Transactions API', () => {
  let app: INestApplication;
  let authenticated = true;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TransactionsController],
      providers: [{ provide: TransactionsService, useValue: transactionsService }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalGuards({
      canActivate: (context) => {
        if (!authenticated) throw new UnauthorizedException();
        context.switchToHttp().getRequest().user = { id: 7 };
        return true;
      },
    });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  beforeEach(() => {
    authenticated = true;
    vi.clearAllMocks();
    transactionsService.create.mockResolvedValue({ id: 19, type: 'EXPENSE', amount: 25 });
    transactionsService.recordContribution.mockResolvedValue({
      transaction: { id: 20 },
      investmentEvent: { id: 30 },
      message: 'Contribution recorded successfully',
    });
    transactionsService.recordWithdrawal.mockResolvedValue({
      transaction: { id: 21 },
      investmentEvent: { id: 31 },
      message: 'Withdrawal recorded successfully',
    });
    transactionsService.findPage.mockResolvedValue({
      data: [{ id: 19, type: 'EXPENSE', amount: 25, date: new Date('2026-10-01'), debitAmount: null, creditAmount: null, balanceAfter: null }],
      pagination: { page: 1, limit: 25, total: 1, totalPages: 1, hasNextPage: false },
    });
    transactionsService.getReporting.mockResolvedValue({
      context: { currency: 'INR', asOf: '2026-12-29T00:00:00.000Z' },
      kpis: { openingBalance: 100, moneyIn: 50, moneyOut: 25, closingBalance: 125 },
      netCashMovement: 25, cashBalanceTrend: [], cashFlowTrend: [], financialMovementBreakdown: { moneyIn: [], moneyOut: [] },
    });
    transactionsService.findByDateRange.mockResolvedValue([{ id: 19, type: 'EXPENSE' }]);
    transactionsService.findOne.mockResolvedValue({ id: 19, type: 'EXPENSE' });
    transactionsService.update.mockResolvedValue({ id: 19, notes: 'Updated' });
    transactionsService.remove.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  describe('GET /api/transactions', () => {
    it('uses bounded pagination defaults and serializes rows and metadata without a reporting summary', async () => {
      const response = await request(app.getHttpServer()).get('/api/transactions');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        data: [{ id: 19, type: 'EXPENSE', amount: 25, date: '2026-10-01T00:00:00.000Z', debitAmount: null, creditAmount: null, balanceAfter: null }],
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1, hasNextPage: false },
      });
      expect(transactionsService.findPage).toHaveBeenCalledWith(7, { page: 1, limit: 25 });
      expect(transactionsService.getReporting).not.toHaveBeenCalled();
    });

    describe('GET /api/transactions/reporting', () => {
      it('routes separately from numeric IDs and forwards only the transformed reporting scope', async () => {
        const response = await request(app.getHttpServer())
          .get('/api/transactions/reporting?accountId=9&period=currentFinancialYear');
        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
          kpis: { openingBalance: 100, moneyIn: 50, moneyOut: 25, closingBalance: 125 },
          netCashMovement: 25, financialMovementBreakdown: { moneyIn: [], moneyOut: [] },
        });
        expect(transactionsService.getReporting).toHaveBeenCalledWith(7, { accountId: 9, period: 'currentFinancialYear' });
        expect(transactionsService.findPage).not.toHaveBeenCalled();
        expect(transactionsService.findOne).not.toHaveBeenCalled();
      });

      it.each(['search=rent', 'page=1', 'limit=25', 'categoryId=1', 'type=INCOME', 'sortBy=date',
        'accountId=0', 'period=unsupported', 'fromDate=invalid', 'fromDate=2026-02-30', 'userId=99'])('rejects invalid or grid-only reporting input: %s', async (query) => {
        const response = await request(app.getHttpServer()).get(`/api/transactions/reporting?${query}`);
        expect(response.status).toBe(400);
        expect(transactionsService.getReporting).not.toHaveBeenCalled();
      });

      it('preserves authentication and domain error mapping for the independent read', async () => {
        authenticated = false;
        expect((await request(app.getHttpServer()).get('/api/transactions/reporting')).status).toBe(401);
        expect(transactionsService.getReporting).not.toHaveBeenCalled();
        authenticated = true;
        transactionsService.getReporting.mockRejectedValueOnce(new BadRequestException('The selected account does not exist.'));
        const response = await request(app.getHttpServer()).get('/api/transactions/reporting?accountId=99');
        expect(response.status).toBe(400);
        expect(response.body.message).toBe('The selected account does not exist.');
      });
    });

    it('filters by a valid transaction type', async () => {
      const response = await request(app.getHttpServer()).get('/api/transactions?type=EXPENSE');

      expect(response.status).toBe(200);
      expect(transactionsService.findPage).toHaveBeenCalledWith(7, { page: 1, limit: 25, type: 'EXPENSE' });
    });

    it('rejects an unsupported transaction type', async () => {
      const response = await request(app.getHttpServer()).get('/api/transactions?type=UNKNOWN');

      expect(response.status).toBe(400);
      expect(transactionsService.findPage).not.toHaveBeenCalled();
    });

    it('returns a page and forwards transformed filters for the authenticated user', async () => {
      const response = await request(app.getHttpServer()).get(
        '/api/transactions?page=2&limit=10&accountId=9&type=EXPENSE&categoryId=5&fromDate=2026-10-01&toDate=2026-10-31&search=rent&sortBy=amount&sortDirection=desc',
      );

      expect(response.status).toBe(200);
      expect(transactionsService.findPage).toHaveBeenCalledWith(
        7,
        expect.objectContaining({
          page: 2,
          limit: 10,
          accountId: 9,
          type: 'EXPENSE',
          categoryId: 5,
          fromDate: '2026-10-01',
          toDate: '2026-10-31',
          search: 'rent',
          sortBy: 'amount',
          sortDirection: 'desc',
        }),
      );
    });

    it.each([
      'page=0', 'page=1.5', 'limit=101', 'limit=0',
      'accountId=invalid', 'categoryId=-1', 'fromDate=invalid', 'fromDate=2026-02-30',
      'sortBy=unsupported', 'sortDirection=up', 'userId=99',
    ])('rejects invalid or unrecognized query values (%s)', async (query) => {
      const response = await request(app.getHttpServer()).get(`/api/transactions?${query}`);

      expect(response.status).toBe(400);
      expect(transactionsService.findPage).not.toHaveBeenCalled();
    });

    it('rejects unauthenticated collection requests before reading transactions', async () => {
      authenticated = false;
      const response = await request(app.getHttpServer()).get('/api/transactions');

      expect(response.status).toBe(401);
      expect(transactionsService.findPage).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/transactions/list', () => {
    it('does not expose the removed list alias or execute a collection read', async () => {
      const response = await request(app.getHttpServer()).get('/api/transactions/list');

      // The remaining numeric ID route rejects "list" with ParseIntPipe.
      expect(response.status).toBe(400);
      expect(transactionsService.findPage).not.toHaveBeenCalled();
      expect(transactionsService.findOne).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/transactions/date-range', () => {
    it('parses the requested date boundaries and scopes the query to the user', async () => {
      const response = await request(app.getHttpServer()).get(
        '/api/transactions/date-range?startDate=2026-10-01&endDate=2026-10-31',
      );

      expect(response.status).toBe(200);
      expect(transactionsService.findByDateRange).toHaveBeenCalledWith(
        7,
        new Date('2026-10-01'),
        new Date('2026-10-31'),
      );
    });

    it('rejects an invalid date boundary before calling the service', async () => {
      const response = await request(app.getHttpServer()).get(
        '/api/transactions/date-range?startDate=not-a-date&endDate=2026-10-31',
      );

      expect(response.status).toBe(400);
      expect(transactionsService.findByDateRange).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/transactions', () => {
    it('creates a transaction with transformed account IDs for the current user', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions')
        .send({
          type: 'EXPENSE',
          amount: 25,
          sourceAccountId: '9',
          date: '2026-10-25',
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 19, type: 'EXPENSE', amount: 25 });
      expect(transactionsService.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'EXPENSE', amount: 25, sourceAccountId: 9 }),
        7,
      );
    });

    it('rejects invalid DTO fields without invoking the service', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions')
        .send({
          type: 'UNKNOWN',
          amount: 25,
          date: '2026-10-25',
          userId: 99,
        });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
      expect(transactionsService.create).not.toHaveBeenCalled();
    });

    it('maps a service balance error to the public bad-request response', async () => {
      transactionsService.create.mockRejectedValueOnce(
        new BadRequestException('Insufficient balance in source account.'),
      );

      const response = await request(app.getHttpServer())
        .post('/api/transactions')
        .send({ type: 'EXPENSE', amount: 25, sourceAccountId: 9, date: '2026-10-25' });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        statusCode: 400,
        code: 'BAD_REQUEST',
        message: 'Insufficient balance in source account.',
      });
    });
  });

  describe('POST /api/transactions/contributions/record', () => {
    it('transforms the amount and records a contribution for the current user', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/contributions/record')
        .send({
          requestId: '3f66f0d7-4676-4c9f-b1d8-975fccd83ba7',
          investmentId: '7',
          amount: '75',
          transactionDate: '2026-10-25',
        });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        transaction: { id: 20 },
        investmentEvent: { id: 30 },
      });
      expect(transactionsService.recordContribution).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: '3f66f0d7-4676-4c9f-b1d8-975fccd83ba7',
          investmentId: '7',
          amount: 75,
        }),
        7,
      );
    });

    it('accepts an existing transaction without amount or date and transforms ids', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/contributions/record')
        .send({ investmentId: '7', existingTransactionId: '50', goalId: '5' });

      expect(response.status).toBe(201);
      expect(transactionsService.recordContribution).toHaveBeenCalledWith(
        expect.objectContaining({ investmentId: '7', existingTransactionId: 50, goalId: 5 }),
        7,
      );
    });

    it('still requires amount and date when no existing transaction is supplied', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/contributions/record')
        .send({ investmentId: '7', goalId: 5 });

      expect(response.status).toBe(400);
      expect(transactionsService.recordContribution).not.toHaveBeenCalled();
    });

    it.each([
      ['goalId 0', { goalId: 0 }],
      ['negative goalId', { goalId: -3 }],
      ['fractional goalId', { goalId: 1.5 }],
      ['non-numeric goalId', { goalId: 'abc' }],
      ['zero existingTransactionId', { existingTransactionId: 0 }],
      ['fractional existingTransactionId', { existingTransactionId: 2.5 }],
    ])('rejects %s', async (_name, extra) => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/contributions/record')
        .send({ investmentId: '7', amount: 75, transactionDate: '2026-10-25', ...extra });

      expect(response.status).toBe(400);
      expect(transactionsService.recordContribution).not.toHaveBeenCalled();
    });

    it('rejects an invalid date even when the existing transaction id is absent', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/contributions/record')
        .send({ investmentId: '7', amount: 75, transactionDate: 'yesterday' });

      expect(response.status).toBe(400);
    });

    it('rejects a non-positive contribution amount', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/contributions/record')
        .send({ investmentId: '7', amount: '0', transactionDate: '2026-10-25' });

      expect(response.status).toBe(400);
      expect(transactionsService.recordContribution).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/transactions/withdrawals/record', () => {
    it('transforms the amount and records a withdrawal for the current user', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/withdrawals/record')
        .send({ investmentId: '7', amount: '50', transactionDate: '2026-10-25' });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        transaction: { id: 21 },
        investmentEvent: { id: 31 },
      });
      expect(transactionsService.recordWithdrawal).toHaveBeenCalledWith(
        expect.objectContaining({ investmentId: '7', amount: 50 }),
        7,
      );
    });

    it('rejects a non-positive withdrawal amount', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/transactions/withdrawals/record')
        .send({ investmentId: '7', amount: '0', transactionDate: '2026-10-25' });

      expect(response.status).toBe(400);
      expect(transactionsService.recordWithdrawal).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/transactions/:id', () => {
    it('parses the transaction ID and returns the matching record', async () => {
      const response = await request(app.getHttpServer()).get('/api/transactions/19');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 19, type: 'EXPENSE' });
      expect(transactionsService.findOne).toHaveBeenCalledWith(19, 7);
    });

    it('rejects a nonnumeric transaction ID', async () => {
      const response = await request(app.getHttpServer()).get('/api/transactions/not-a-number');

      expect(response.status).toBe(400);
      expect(transactionsService.findOne).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /api/transactions/:id', () => {
    it('updates a transaction with the parsed ID and current user', async () => {
      const response = await request(app.getHttpServer())
        .patch('/api/transactions/19')
        .send({ notes: 'Updated' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 19, notes: 'Updated' });
      expect(transactionsService.update).toHaveBeenCalledWith(19, { notes: 'Updated' }, 7);
    });
  });

  describe('DELETE /api/transactions/:id', () => {
    it('deletes a transaction with the parsed ID and current user', async () => {
      const response = await request(app.getHttpServer()).delete('/api/transactions/19');

      expect(response.status).toBe(200);
      expect(transactionsService.remove).toHaveBeenCalledWith(19, 7);
    });
  });
});