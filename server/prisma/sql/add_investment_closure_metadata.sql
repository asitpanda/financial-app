BEGIN;

ALTER TABLE public.investments
    ADD COLUMN "closedAt" TIMESTAMP(3),
    ADD COLUMN "closingBenefitId" INTEGER;

CREATE UNIQUE INDEX "investments_closingBenefitId_key"
    ON public.investments ("closingBenefitId");

ALTER TABLE public.investments
    ADD CONSTRAINT "investments_closingBenefitId_fkey"
    FOREIGN KEY ("closingBenefitId") REFERENCES public.investment_benefits(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
