// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  CircularProgress,
  Modal,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import AppButton from '../../../components/common/AppButton';
import ConfirmDialog from '../../../components/dialogs/ConfirmDialog';
import {
  LabelCurrencyField,
  LabeledDateField,
  LabeledSelectField,
  LabeledTextField,
  LabeledTextareaField,
} from '../../../components/common';
import { getProfitLossHexColor } from '../../../colors';
import { INVESTMENT_BENEFIT_OPTIONS } from '../../../utils/investmentHelpers';
import { useCurrencyFormatter } from '../../../utils/currency';
import { useDateFormatter } from '../../../utils/date';
import {
  useRecordInvestmentContribution,
  useRecordInvestmentIncomeCredit,
  useRecordInvestmentWithdrawal,
  useSkipCurrentInvestmentContribution,
  useUpdateInvestmentEvent,
} from '../hooks/useContributionPlans';
import {
  useCreateInvestmentBenefit,
  useQuickRealizeInvestmentBenefit,
  useRealizeInvestmentBenefit,
  useUpdateInvestmentBenefit,
} from '../hooks/useInvestmentBenefits';
import { useQuery } from '@tanstack/react-query';
import { useGoals } from '../../goals/useGoals';
import transactionApi from '../../transactions/transactions.api';
import { useNotificationStore } from '../../../store/notificationStore';
import { INVESTMENT_EVENT_TYPES } from '../../../types/investmentEventTypes';

interface ActivityAccount {
  id: string | number;
  currency?: string;
  name?: string;
  displayName?: string;
  institutionName?: string;
  accountNumberMasked?: string;
  currentBalance?: number;
  isActive?: boolean;
}

interface RecordInvestmentActivityModalProps {
  open: boolean;
  onClose: () => void;
  investment: any;
  contributionPlan?: any;
  accounts?: ActivityAccount[];
  initialMode?: string;
  editingEvent?: any;
  editingBenefit?: any;
  realizationBenefit?: any;
  closeMode?: boolean;
}

const modalStyle = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: { xs: 'calc(100% - 32px)', sm: 520 },
  maxHeight: 'calc(100vh - 32px)',
  overflowY: 'auto',
  bgcolor: 'background.paper',
  borderRadius: 2,
  boxShadow: 24,
  p: 3,
};

const MODES = {
  contribution: {
    label: 'Contribution',
    title: 'Record Contribution',
    submitLabel: 'Record Contribution',
    dateLabel: 'Contribution date',
    helperText: 'Moves money from the linked funding account and increases invested principal.',
  },
  withdrawal: {
    label: 'Principal Withdrawal',
    title: 'Record Principal Withdrawal',
    submitLabel: 'Record Withdrawal',
    dateLabel: 'Withdrawal date',
    helperText: 'Moves principal back to the linked receiving account and reduces invested principal.',
  },
  income_credit: {
    label: 'Income Credit',
    title: 'Capture Income Credit',
    submitLabel: 'Capture Income Credit',
    dateLabel: 'Credit date',
    helperText: 'Records income retained inside this investment. No money enters a financial account.',
  },
  benefit: {
    label: 'Benefit',
    title: 'Add Investment Benefit',
    submitLabel: 'Add Benefit',
    dateLabel: 'Expected benefit date',
    helperText: 'Adds a future contractual payout to this investment.',
  },
};

export default function RecordInvestmentActivityModal({
  open,
  onClose,
  investment,
  contributionPlan,
  accounts = [],
  initialMode = 'contribution',
  editingEvent = null,
  editingBenefit = null,
  realizationBenefit = null,
  closeMode = false,
}: RecordInvestmentActivityModalProps) {
  const formatAmount = useCurrencyFormatter();
  const formatDate = useDateFormatter();
  const formatCurrency = (value) => formatAmount(value, investment?.currency || 'INR', { minimumFractionDigits: undefined, maximumFractionDigits: undefined });
  const activityRequest = useRef({ signature: '', requestId: '' });
  const isEditing = Boolean(editingEvent?.id);
  const editingMode = editingEvent?.eventType === INVESTMENT_EVENT_TYPES.WITHDRAWAL_PRINCIPAL
    ? 'withdrawal'
    : [INVESTMENT_EVENT_TYPES.CONTRIBUTION, INVESTMENT_EVENT_TYPES.PREMIUM, INVESTMENT_EVENT_TYPES.OPENING_BALANCE].includes(editingEvent?.eventType)
      ? 'contribution'
      : 'income_credit';
  const isEditingBenefit = Boolean(editingBenefit?.id);
  const isRealizingBenefit = Boolean(realizationBenefit?.id);
  const [mode, setMode] = useState(isEditingBenefit || isRealizingBenefit || closeMode ? 'benefit' : isEditing ? 'income_credit' : initialMode);
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [amount, setAmount] = useState('');
  const [benefitType, setBenefitType] = useState('MATURITY');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [goalId, setGoalId] = useState('');
  const [paymentSource, setPaymentSource] = useState('new');
  const [existingTransactionId, setExistingTransactionId] = useState('');
  const [error, setError] = useState('');
  const [action, setAction] = useState(null);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const { data: goalList } = useGoals();
  const recordContribution = useRecordInvestmentContribution();
  const recordWithdrawal = useRecordInvestmentWithdrawal();
  const recordIncomeCredit = useRecordInvestmentIncomeCredit();
  const updateInvestmentEvent = useUpdateInvestmentEvent();
  const createInvestmentBenefit = useCreateInvestmentBenefit();
  const updateInvestmentBenefit = useUpdateInvestmentBenefit();
  const realizeInvestmentBenefit = useRealizeInvestmentBenefit();
  const quickRealizeInvestmentBenefit = useQuickRealizeInvestmentBenefit();
  const skipContribution = useSkipCurrentInvestmentContribution();
  const pushNotification = useNotificationStore((state) => state.pushNotification);
  const pending = Boolean(action);
  const goalOptions = [
    { value: '', label: 'No linked goal' },
    ...(Array.isArray(goalList) ? goalList : [])
      .filter((goal) => !goal.trackingMode || goal.trackingMode === 'SAVINGS')
      .map((goal) => ({ value: String(goal._id || goal.id), label: goal.name || 'Untitled Goal' })),
  ];
  const modeConfig = MODES[mode];
  const recurringContributionPlan = contributionPlan ?? investment?.activeContributionPlan;
  const isRecurringContributionAmountLocked = mode === 'contribution' && (
    isEditing ? Boolean(editingEvent?.recurringPlanId) : Boolean(recurringContributionPlan?.id)
  );
  const resolvedAccountId =
    investment?.accountId != null && investment?.accountId !== ''
      ? String(investment.accountId)
      : '';
  const linkedAccount = accounts.find(
    (account) => String(account.id) === resolvedAccountId,
  );
  const accountLabel =
    linkedAccount?.displayName ||
    linkedAccount?.name ||
    linkedAccount?.institutionName ||
    (resolvedAccountId ? `Account ${resolvedAccountId}` : 'No linked account');
  const availableBalance = Number(linkedAccount?.currentBalance ?? 0);
  const requestedContributionAmount = Number(amount);
  const linkingExisting = mode === 'contribution' && !isEditing && paymentSource === 'existing';
  const { data: candidatePage, isFetching: loadingCandidates } = useQuery({
    queryKey: ['transactions', 'investment-link-candidates', resolvedAccountId],
    queryFn: () => transactionApi.getPage({ page: 1, limit: 100, accountId: Number(resolvedAccountId), sortBy: 'date', sortDirection: 'desc' }),
    enabled: open && linkingExisting && Boolean(resolvedAccountId),
  });
  const candidateTransactions = (candidatePage?.data || []).filter((tx) =>
    !tx.investment &&
    ['EXPENSE', 'TRANSFER', 'INVESTMENT'].includes(tx.type) &&
    Number(tx.sourceAccountId) === Number(resolvedAccountId));
  const selectedCandidate = candidateTransactions.find((tx) => String(tx.id) === existingTransactionId);
  const candidateGoal = selectedCandidate?.goalId
    ? (Array.isArray(goalList) ? goalList : []).find((goal) => String(goal._id || goal.id) === String(selectedCandidate.goalId))
    : null;
  const hasInsufficientContributionBalance =
    mode === 'contribution' && !isEditing && !linkingExisting &&
    requestedContributionAmount > 0 &&
    requestedContributionAmount > availableBalance;
  const hasLinkedAccount = Boolean(resolvedAccountId);
  const destinationAccountOptions = accounts
    .filter((account) => account?.isActive !== false && (!account.currency || account.currency.toUpperCase() === String(investment?.currency || 'INR').toUpperCase()))
    .map((account) => ({
      value: String(account.id),
      label: [account.displayName || account.name, account.institutionName, account.accountNumberMasked]
        .filter(Boolean)
        .join(' · '),
    }));
  const currentValue = Number(investment?.currentValue ?? investment?.totalInvested ?? 0);
  const totalInvested = Number(investment?.totalInvested ?? 0);

  useEffect(() => {
    if (!open) return;
    if (isRealizingBenefit) {
      setMode('benefit');
      setDate(realizationBenefit?.benefitDate ? dayjs(realizationBenefit.benefitDate).format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD'));
      setAmount(realizationBenefit?.amount != null ? String(realizationBenefit.amount) : String(currentValue));
      setBenefitType(realizationBenefit?.benefitType || 'SURRENDER');
      setDestinationAccountId(
        realizationBenefit?.destinationAccountId != null
          ? String(realizationBenefit.destinationAccountId)
          : resolvedAccountId,
      );
      setNotes(realizationBenefit?.notes || '');
      setError('');
      setAction(null);
      setConfirmationOpen(false);
      return;
    }
    if (closeMode) {
      setMode('benefit');
      setDate(dayjs().format('YYYY-MM-DD'));
      setAmount(String(currentValue));
      setBenefitType('SURRENDER');
      setDestinationAccountId(resolvedAccountId);
      setNotes('');
      setError('');
      setAction(null);
      setConfirmationOpen(false);
      return;
    }
    if (isEditingBenefit) {
      setMode('benefit');
      setDate(editingBenefit?.benefitDate ? dayjs(editingBenefit.benefitDate).format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD'));
      setAmount(editingBenefit?.amount != null ? String(editingBenefit.amount) : '');
      setBenefitType(editingBenefit?.benefitType || 'MATURITY');
      setDestinationAccountId(
        editingBenefit?.destinationAccountId != null
          ? String(editingBenefit.destinationAccountId)
          : resolvedAccountId,
      );
      setNotes(editingBenefit?.notes || '');
      setError('');
      setAction(null);
      setConfirmationOpen(false);
      return;
    }
    if (isEditing) {
      setMode(editingMode);
      setDate(editingEvent?.eventDate ? dayjs(editingEvent.eventDate).format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD'));
      setAmount(editingEvent?.amount != null ? String(editingEvent.amount) : '');
      setNotes(editingEvent?.notes || '');
      setError('');
      setAction(null);
      setConfirmationOpen(false);
      return;
    }
    setMode(initialMode);
    setDate(dayjs().format('YYYY-MM-DD'));
    setAmount(recurringContributionPlan?.amount && initialMode === 'contribution' ? String(recurringContributionPlan.amount) : '');
    setBenefitType('MATURITY');
    setDestinationAccountId(resolvedAccountId);
    setNotes('');
    setGoalId('');
    setPaymentSource('new');
    setExistingTransactionId('');
    setError('');
    setAction(null);
    setConfirmationOpen(false);
  }, [open, investment?.id, contributionPlan?.id, contributionPlan?.amount, recurringContributionPlan?.id, recurringContributionPlan?.amount, initialMode, isEditing, editingEvent, isEditingBenefit, editingBenefit, isRealizingBenefit, realizationBenefit, closeMode, currentValue, resolvedAccountId]);

  const handleModeChange = (_event, nextMode) => {
    if (!nextMode || pending || isEditing) return;
    setMode(nextMode);
    setAmount(nextMode === 'contribution' && recurringContributionPlan?.amount ? String(recurringContributionPlan.amount) : '');
    setError('');
  };

  const submit = async () => {
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError('Enter a positive amount.');
      return;
    }

    if (linkingExisting && !selectedCandidate) {
      setError('Select the transaction to link.');
      return;
    }

    if (mode === 'contribution' && !isEditing && !linkingExisting && numericAmount > availableBalance) {
      setError(`Insufficient balance in ${accountLabel}. Available: ${formatCurrency(availableBalance)}.`);
      return;
    }

    if (mode === 'withdrawal' && numericAmount > Number(investment?.totalInvested || 0) + (isEditing ? Number(editingEvent?.amount || 0) : 0)) {
      setError('Withdrawal cannot exceed invested principal.');
      return;
    }

    if ((isRealizingBenefit || closeMode) && !destinationAccountId) {
      setError('Select a destination account before realizing this benefit.');
      return;
    }

    if (isRealizingBenefit || closeMode) {
      setConfirmationOpen(true);
      return;
    }

    await performSubmit(numericAmount);
  };

  const performSubmit = async (numericAmount) => {

    setAction('record');
    setError('');
    const signature = JSON.stringify({ investmentId: investment.id, planId: contributionPlan?.id, mode, amount: numericAmount, date, notes, goalId, existingTransactionId });
    if (activityRequest.current.signature !== signature) {
      activityRequest.current = { signature, requestId: crypto.randomUUID() };
    }
    try {
      if (isRealizingBenefit) {
        const destinationId = Number(destinationAccountId);
        await realizeInvestmentBenefit.mutateAsync({
          investmentId: String(investment.id),
          benefitId: realizationBenefit.id,
          payload: {
            benefitAmount: numericAmount,
            benefitDate: date,
            destinationAccountId: destinationId,
            notes: notes || undefined,
            components: [
              {
                eventType: INVESTMENT_EVENT_TYPES.BENEFIT_RECEIPT,
                amount: numericAmount,
                eventDate: date,
                notes: notes || undefined,
                transaction: {
                  type: 'INVESTMENT',
                  destinationAccountId: destinationId,
                },
              },
            ],
            closesInvestment: closeMode || benefitType === 'SURRENDER',
          },
        });
      } else if (closeMode) {
        const destinationId = Number(destinationAccountId);
        await quickRealizeInvestmentBenefit.mutateAsync({
          investmentId: String(investment.id),
          payload: {
            benefitType: 'SURRENDER',
            amount: numericAmount,
            benefitDate: date,
            benefitNotes: notes || undefined,
            destinationAccountId: destinationId,
            eventType: INVESTMENT_EVENT_TYPES.BENEFIT_RECEIPT,
            eventDate: date,
            notes: notes || undefined,
            transaction: {
              type: 'INVESTMENT',
              destinationAccountId: destinationId,
            },
            closesInvestment: true,
          },
        });
      } else if (isEditingBenefit) {
        await updateInvestmentBenefit.mutateAsync({
          investmentId: String(investment.id),
          benefitId: editingBenefit.id,
          payload: {
            benefitType,
            amount: numericAmount,
            benefitDate: date,
            notes: notes || undefined,
            destinationAccountId: destinationAccountId ? Number(destinationAccountId) : null,
          },
        });
      } else if (isEditing) {
        await updateInvestmentEvent.mutateAsync({
          investmentId: String(investment.id),
          eventId: editingEvent.id,
          payload: {
            eventDate: date,
            amount: numericAmount,
            netAmount: numericAmount,
            notes,
          },
        });
      } else if (mode === 'contribution' && linkingExisting) {
        await recordContribution.mutateAsync({
          investmentId: String(investment.id),
          existingTransactionId: Number(existingTransactionId),
          ...(contributionPlan?.id ? { contributionPlanId: String(contributionPlan.id) } : {}),
          ...(goalId && !selectedCandidate?.goalId ? { goalId: Number(goalId) } : {}),
          notes: notes || undefined,
        });
      } else if (mode === 'contribution') {
        await recordContribution.mutateAsync({
          requestId: activityRequest.current.requestId,
          investmentId: String(investment.id),
          ...(contributionPlan?.id ? { contributionPlanId: String(contributionPlan.id) } : {}),
          ...(goalId ? { goalId: Number(goalId) } : {}),
          amount: numericAmount,
          transactionDate: date,
          notes: notes || `Contribution for ${investment.name}`,
        });
      } else if (mode === 'withdrawal') {
        await recordWithdrawal.mutateAsync({
          requestId: activityRequest.current.requestId,
          investmentId: String(investment.id),
          amount: numericAmount,
          transactionDate: date,
          notes: notes || undefined,
        });
      } else if (mode === 'benefit') {
        await createInvestmentBenefit.mutateAsync({
          investmentId: String(investment.id),
          payload: {
            benefitType,
            amount: numericAmount,
            benefitDate: date,
            notes: notes || undefined,
            destinationAccountId: destinationAccountId ? Number(destinationAccountId) : null,
          },
        });
      } else {
        await recordIncomeCredit.mutateAsync({
          investmentId: String(investment.id),
          payload: {
            eventType: INVESTMENT_EVENT_TYPES.INCOME_CREDIT,
            status: 'CONFIRMED',
            eventSource: 'MANUAL',
            eventDate: date,
            amount: numericAmount,
            netAmount: numericAmount,
            notes: notes || undefined,
          },
        });
      }

      activityRequest.current = { signature: '', requestId: '' };
      pushNotification({ type: 'success', message: isRealizingBenefit || closeMode ? 'Investment benefit realized and investment closed successfully' : isEditingBenefit ? 'Investment benefit updated successfully' : isEditing ? 'Investment activity updated successfully' : `${modeConfig.label} recorded successfully` });
      onClose();
    } catch (requestError) {
      setError(requestError?.response?.data?.message || requestError?.message || `Failed to record ${modeConfig.label.toLowerCase()}`);
    } finally {
      setAction(null);
    }
  };

  const confirmSubmit = async () => {
    setConfirmationOpen(false);
    setAction('record');
    await performSubmit(Number(amount));
  };

  const skipCurrentContribution = async () => {
    if (!investment?.id || !contributionPlan?.id) return;

    setAction('skip');
    setError('');
    try {
      await skipContribution.mutateAsync({
        investmentId: investment.id,
        planId: contributionPlan.id,
        payload: { notes: notes || undefined },
      });
      pushNotification({ type: 'success', message: 'Scheduled contribution skipped' });
      onClose();
    } catch (requestError) {
      setError(requestError?.response?.data?.message || requestError?.message || 'Failed to skip contribution');
    } finally {
      setAction(null);
    }
  };

  const showAccount = !isEditing && !isEditingBenefit && (mode === 'contribution' || mode === 'withdrawal');
  const showBenefitDestination = mode === 'benefit';
  const accountLabelText = mode === 'contribution' ? 'Funding account' : 'Receiving account';
  const showSkip = !isEditing && !isEditingBenefit && mode === 'contribution' && Boolean(contributionPlan?.id && contributionPlan?.nextDueDate);

  return (
    <>
      <Modal open={open} onClose={pending ? undefined : onClose} aria-labelledby="record-investment-activity-modal">
      <Box sx={modalStyle}>
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'flex-start', sm: 'flex-start' },
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography id="record-investment-activity-modal" variant="h6" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
              {isRealizingBenefit ? 'Realize Investment Benefit' : closeMode ? 'Close Investment' : isEditingBenefit ? 'Edit Investment Benefit' : isEditing ? `Edit ${modeConfig.label}` : 'Record Investment Activity'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {investment?.name}
            </Typography>
          </Box>
          <Box sx={{ flexShrink: 0, textAlign: { xs: 'left', sm: 'right' } }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              Current:{' '}
              <Typography
                component="span"
                variant="inherit"
                sx={{ fontWeight: 700, color: getProfitLossHexColor(currentValue - totalInvested) }}
              >
                {formatCurrency(currentValue)}
              </Typography>
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
              Invested:{' '}
              <Typography component="span" variant="inherit" sx={{ fontWeight: 700, color: 'text.primary' }}>
                {formatCurrency(totalInvested)}
              </Typography>
            </Typography>
          </Box>
        </Box>

        {!isEditing && !isEditingBenefit && !isRealizingBenefit && !closeMode ? (
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={mode}
            onChange={handleModeChange}
            aria-label="Investment activity type"
            sx={{ mt: 2.25 }}
          >
            {Object.entries(MODES).map(([value, config]) => (
              <ToggleButton
                key={value}
                value={value}
                aria-label={config.label}
                sx={{
                  textTransform: 'none',
                  flex: 1,
                  whiteSpace: 'nowrap',
                  '&.Mui-selected': {
                    color: 'primary.contrastText',
                    bgcolor: 'primary.main',
                    borderColor: 'primary.main',
                  },
                  '&.Mui-selected:hover': {
                    bgcolor: 'primary.dark',
                  },
                }}
              >
                {config.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        ) : null}

        <Stack spacing={1} sx={{ mt: 2.25 }}>
          <Alert severity={mode === 'income_credit' || mode === 'benefit' ? 'info' : 'warning'}>
            {isRealizingBenefit || closeMode
              ? 'Review the final settlement amount, date, and destination account before closing this investment.'
              : modeConfig.helperText}
          </Alert>

          {showBenefitDestination ? (
            <LabeledSelectField
              labelText="Benefit type"
              value={benefitType}
              onChange={(event) => setBenefitType(event.target.value)}
              options={INVESTMENT_BENEFIT_OPTIONS}
              disabled={isRealizingBenefit || closeMode}
            />
          ) : null}

          {mode === 'benefit' ? (
            <LabeledSelectField
              labelText="Benefit destination account"
              value={destinationAccountId}
              onChange={(event) => setDestinationAccountId(event.target.value)}
              options={destinationAccountOptions}
              errorMessage={!destinationAccountId ? 'No destination account available' : ''}
              helperText={destinationAccountId === resolvedAccountId ? 'Selected linked account.' : 'Used when this benefit is realized.'}
            />
          ) : null}

          {showAccount ? (
            <LabeledTextField
              labelText={accountLabelText}
              value={accountLabel}
              errorMessage={!hasLinkedAccount ? 'No linked account' : ''}
              helperText={
                hasLinkedAccount ? (
                  <>
                    Current available amount:{' '}
                    <Typography component="span" variant="inherit" sx={{ fontWeight: 700, color: 'text.primary' }}>
                      {formatCurrency(availableBalance)}
                    </Typography>
                  </>
                ) : mode === 'contribution' ? (
                  "This contribution uses the investment's linked account."
                ) : (
                  "This withdrawal is deposited into the investment's linked account."
                )
              }
              slotProps={{ input: { readOnly: true } }}
            />
          ) : null}

          {mode === 'contribution' && contributionPlan?.nextDueDate ? (
            <LabeledTextField
              labelText="Scheduled due contribution"
              value={formatDate(contributionPlan.nextDueDate)}
              slotProps={{ input: { readOnly: true } }}
            />
          ) : null}

          {mode === 'contribution' && !isEditing ? (
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              value={paymentSource}
              onChange={(_event, next) => {
                if (!next || pending) return;
                setPaymentSource(next);
                setExistingTransactionId('');
                setAmount(next === 'new' && recurringContributionPlan?.amount ? String(recurringContributionPlan.amount) : '');
                setError('');
              }}
            >
              <ToggleButton value="new" sx={{ textTransform: 'none' }}>New payment</ToggleButton>
              <ToggleButton value="existing" sx={{ textTransform: 'none' }}>Link existing transaction</ToggleButton>
            </ToggleButtonGroup>
          ) : null}

          {linkingExisting ? (
            <LabeledSelectField
              labelText="Transaction"
              value={existingTransactionId}
              onChange={(event) => {
                const tx = candidateTransactions.find((item) => String(item.id) === event.target.value);
                setExistingTransactionId(event.target.value);
                setAmount(tx ? String(tx.amount) : '');
                setDate(tx ? dayjs(tx.date).format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD'));
              }}
              options={candidateTransactions.map((tx) => ({
                value: String(tx.id),
                label: `${formatDate(tx.date)} · ${formatCurrency(tx.amount)}${tx.notes ? ` · ${tx.notes}` : ''}`,
              }))}
              helperText={loadingCandidates
                ? 'Loading transactions...'
                : candidateTransactions.length
                  ? `Only unlinked payments from ${accountLabel} are listed. No new money is deducted.`
                  : `No unlinked payments found from ${accountLabel}.`}
            />
          ) : null}

          <LabeledDateField
            disabled={linkingExisting}
            labelText={modeConfig.dateLabel}
            value={date ? dayjs(date) : null}
            onChange={(value) => setDate(value ? value.format('YYYY-MM-DD') : '')}
          />
          <LabelCurrencyField
            labelText="Amount"
            currencyCode={investment?.currency || 'INR'}
            value={amount}
            onValueChange={setAmount}
            slotProps={{ input: { readOnly: isRecurringContributionAmountLocked || linkingExisting } }}
          />
          {hasInsufficientContributionBalance ? (
            <Alert severity="error">
              Insufficient balance in {accountLabel}. Available: {formatCurrency(availableBalance)}.
            </Alert>
          ) : null}
          {linkingExisting && candidateGoal ? (
            <LabeledTextField
              labelText="Goal"
              value={candidateGoal.name || 'Linked goal'}
              helperText="This transaction already counts toward this goal."
              slotProps={{ input: { readOnly: true } }}
            />
          ) : null}
          {mode === 'contribution' && !isEditing && !(linkingExisting && selectedCandidate?.goalId) ? (
            <LabeledSelectField
              labelText="Goal (Optional)"
              value={goalId}
              onChange={(event) => setGoalId(event.target.value)}
              options={goalOptions}
              helperText="Counts this contribution toward the selected savings goal."
            />
          ) : null}
          <LabeledTextareaField
            labelText="Notes (Optional)"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            minRows={2}
          />
          {error ? <Alert severity="error">{error}</Alert> : null}
        </Stack>

        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column-reverse', sm: 'row' },
            justifyContent: 'space-between',
            gap: 1,
            mt: 3,
          }}
        >
          <AppButton variant="outlined" onClick={onClose} disabled={pending} sx={{ whiteSpace: 'nowrap' }}>
            Cancel
          </AppButton>
          <Box sx={{ display: 'flex', gap: 1, flex: { sm: 1 }, justifyContent: { sm: 'flex-end' } }}>
            {showSkip ? (
              <AppButton variant="outlined" color="warning" onClick={skipCurrentContribution} disabled={pending} sx={{ whiteSpace: 'nowrap' }}>
                {action === 'skip' ? <CircularProgress size={18} sx={{ mr: 0.75 }} /> : null}
                Skip Current
              </AppButton>
            ) : null}
            <AppButton
              variant="contained"
              onClick={submit}
              disabled={pending || (showAccount && !hasLinkedAccount) || hasInsufficientContributionBalance}
              sx={{ whiteSpace: 'nowrap' }}
            >
              {action === 'record' ? <CircularProgress size={18} sx={{ mr: 0.75 }} /> : null}
              {isRealizingBenefit || closeMode ? 'Save and Realize' : isEditingBenefit || isEditing ? 'Save Changes' : modeConfig.submitLabel}
            </AppButton>
          </Box>
        </Box>
      </Box>
    </Modal>
    <ConfirmDialog
      open={confirmationOpen}
      title={closeMode ? 'Confirm Investment Closure' : 'Confirm Benefit Realization'}
      description={`Cash received: ${formatCurrency(Number(amount))}
    Destination account: ${destinationAccountOptions.find((option) => option.value === String(destinationAccountId))?.label || destinationAccountId}
    Settlement date: ${date}${closeMode || benefitType === 'SURRENDER' ? '\n\nThe investment will be closed and any active contribution plan will be paused.' : ''}`}
      confirmLabel={closeMode ? 'Confirm and Close' : 'Confirm and Realize'}
      confirmColor="success"
      loading={pending}
      onCancel={() => setConfirmationOpen(false)}
      onConfirm={confirmSubmit}
      />
    </>
  );
}