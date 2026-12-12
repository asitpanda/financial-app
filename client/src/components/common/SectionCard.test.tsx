import { describe, expect, it } from 'vitest';
import SectionCard from './SectionCard';
import { renderWithProviders, screen } from '../../test/test-utils';

describe('SectionCard', () => {
  it('defaults to 480px, accepts controlled heights, and supports natural sizing', () => {
    const renderCard = (height?: number | string) => (
      <SectionCard title="Payments" height={height} className="payment-card" contentClassName="payment-content">
        <span>Scheduled payments</span>
      </SectionCard>
    );
    const { container, rerender } = renderWithProviders(renderCard(420));
    const card = container.querySelector('.payment-card');
    const content = container.querySelector('.payment-content');

    expect(card).toHaveStyle({ height: '420px', overflow: 'hidden' });
    expect(content).toHaveStyle({ overflowY: 'auto', minHeight: '0' });
    expect(screen.getByText('Payments')).toBeInTheDocument();
    expect(screen.getByText('Scheduled payments')).toBeInTheDocument();

    rerender(renderCard(320));
    expect(card).toHaveStyle({ height: '320px' });
    expect(content).toHaveStyle({ overflowY: 'auto' });

    rerender(renderCard());
    expect(card).toHaveStyle({ height: '480px', overflow: 'hidden' });
    expect(content).toHaveStyle({ overflowY: 'auto' });

    rerender(renderCard('auto'));
    expect(card).toHaveStyle({ height: 'auto' });
    expect(card).not.toHaveStyle({ overflow: 'hidden' });
    expect(content).not.toHaveStyle({ overflowY: 'auto' });
    expect(screen.getByText('Scheduled payments')).toBeInTheDocument();
  });

  it('renders its heading, subtitle, action, and content', () => {
    renderWithProviders(
      <SectionCard title="Accounts" subtitle="Your linked accounts" action={<button type="button">Add</button>}>
        <span>Checking account</span>
      </SectionCard>,
    );

    expect(screen.getByText('Accounts')).toBeInTheDocument();
    expect(screen.getByText('Your linked accounts')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(screen.getByText('Checking account')).toBeInTheDocument();
  });

  it('renders EmptyState instead of children when empty', () => {
    renderWithProviders(
      <SectionCard empty emptyState={{ title: 'No transactions' }}>
        <span>Should not render</span>
      </SectionCard>,
    );

    expect(screen.getByText('No transactions')).toBeInTheDocument();
    expect(screen.queryByText('Should not render')).not.toBeInTheDocument();
  });
});
