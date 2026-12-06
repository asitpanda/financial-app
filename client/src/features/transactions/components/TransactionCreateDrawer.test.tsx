import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, userEvent, waitFor } from '../../../test/test-utils';
import TransactionCreateDrawer from './TransactionCreateDrawer';
import { GoalTrackingMode, type GoalRecord } from '../../goals/goal.types';

const mocks = vi.hoisted(() => ({
  save: vi.fn(), notify: vi.fn(), retry: vi.fn(), pending: false, loading: false, failed: false,
}));

vi.mock('../useTransactions', () => ({
  useSaveTransaction: () => ({ mutateAsync: mocks.save, isPending: mocks.pending }),
  useTransactionReferenceData: () => ({
    data: mocks.loading || mocks.failed ? undefined : { categories: [], goals: [], accounts: [] },
    isPending: mocks.loading, isError: mocks.failed, refetch: mocks.retry,
  }),
}));
vi.mock('../../../store/notificationStore', () => ({
  useNotificationStore: () => mocks.notify,
}));
vi.mock('./TransactionsAddEditDrawer', () => ({
  default: ({ open, initialValues, onSubmit, onClose, submitting, submitDisabled, onRetry }: any) => open ? (
    <section>
      <output aria-label="Initial values">{JSON.stringify(initialValues)}</output>
      <button disabled={submitting || submitDisabled} onClick={() => void onSubmit({ amount: 50, ...initialValues })}>Save</button>
      <button disabled={submitting} onClick={onClose}>Cancel</button>
      {onRetry ? <button onClick={onRetry}>Retry</button> : null}
    </section>
  ) : null,
}));

const goal = {
  id: 'goal-3', name: 'Buy gold', categoryLabelSnapshot: 'Shopping',
  trackingMode: GoalTrackingMode.PURCHASE, targetAmount: 250000, currentAmount: 150000,
} as GoalRecord;

describe('TransactionCreateDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.save.mockReset();
    mocks.pending = false;
    mocks.loading = false;
    mocks.failed = false;
  });

  it.each([
    [GoalTrackingMode.PURCHASE, 'EXPENSE'], [GoalTrackingMode.SAVINGS, 'TRANSFER'],
  ])('prefills %s goal context without assuming an account or amount', (trackingMode, type) => {
    renderWithProviders(<TransactionCreateDrawer open goal={{ ...goal, trackingMode }} onClose={vi.fn()} onSaved={vi.fn()} />);
    const initial = JSON.parse(screen.getByLabelText('Initial values').textContent!);
    expect(initial).toEqual({ goalId: 'goal-3', type, category: 'Shopping' });
    expect(initial).not.toHaveProperty('id');
    expect(initial).not.toHaveProperty('amount');
    expect(initial).not.toHaveProperty('sourceAccountId');
  });

  it('creates rather than edits a transaction and returns only after saving', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    mocks.save.mockResolvedValue({ id: 'new-trx' });
    renderWithProviders(<TransactionCreateDrawer open goal={goal} onClose={vi.fn()} onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(mocks.save).toHaveBeenCalledWith({
      payload: { goalId: 'goal-3', type: 'EXPENSE', category: 'Shopping', amount: 50 }, selectedTransaction: null,
    });
    expect(mocks.notify).toHaveBeenCalledWith({ type: 'success', message: 'Transaction added successfully' });
  });

  it('preserves context on save failure and permits a retry', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    mocks.save.mockRejectedValueOnce({ response: { data: { message: ['Insufficient funds'] } } }).mockResolvedValueOnce({});
    renderWithProviders(<TransactionCreateDrawer open goal={goal} onClose={vi.fn()} onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.notify).toHaveBeenCalledWith({ type: 'error', message: 'Insufficient funds' }));
    expect(onSaved).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  });

  it('allows cancellation while loading and prevents saving without references', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mocks.loading = true;
    renderWithProviders(<TransactionCreateDrawer open onClose={onClose} onSaved={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('offers reference-data retry and blocks duplicate submission while saving', async () => {
    const user = userEvent.setup();
    mocks.failed = true;
    const view = renderWithProviders(<TransactionCreateDrawer open onClose={vi.fn()} onSaved={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(mocks.retry).toHaveBeenCalledOnce();
    mocks.failed = false;
    mocks.pending = true;
    view.rerender(<TransactionCreateDrawer open onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});