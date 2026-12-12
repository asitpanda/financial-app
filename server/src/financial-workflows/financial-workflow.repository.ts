import { Inject, Injectable } from '@nestjs/common';
import type {
  FinancialWorkflowDataSource,
  FinancialWorkflowSession,
} from './financial-workflow.port';

@Injectable()
export class FinancialWorkflowRepository {
  constructor(
    @Inject('FINANCIAL_WORKFLOW_DATA_SOURCE')
    private readonly source: FinancialWorkflowDataSource,
  ) {}

  read() {
    return this.source.read();
  }

  run<T>(work: (session: FinancialWorkflowSession) => Promise<T>) {
    return this.source.run(work);
  }
}
