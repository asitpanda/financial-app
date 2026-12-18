import type { ReactNode } from "react";
import { Box, MenuItem, Select, Stack } from "@mui/material";
import type { GridColDef, GridSortModel } from "@mui/x-data-grid";
import EmptyState from "../../../components/common/EmptyState";
import {
  DataTable,
  FilterBar,
  KpiCard,
  SearchBar,
  SectionCard,
} from "../../../components/common";
import Icon from "@mdi/react";
import {
  mdiBankOutline,
  mdiCalendarClockOutline,
  mdiCheckCircleOutline,
  mdiShieldCheckOutline,
} from "@mdi/js";
import type { Investment, InvestmentSummaryPagination } from "../types/investment.types";

interface InvestmentsAssetsViewProps {
  filteredInvestments: Investment[];
  columns: readonly GridColDef<Investment>[];
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  categoryOptions: Array<{ value: string; label: string }>;
  treatmentFilter?: string;
  onTreatmentFilterChange?: (value: string) => void;
  onResetFilters: () => void;
  onCreateInvestment: () => void;
  isFirstInvestmentSetup: boolean;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  showSummaryCards?: boolean;
  pagination: InvestmentSummaryPagination;
  onPageChange: (page: number, pageSize: number) => void;
  sortModel?: GridSortModel;
  onSortModelChange?: (model: GridSortModel) => void;
}

export default function InvestmentsAssetsView({
  filteredInvestments,
  columns,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  categoryOptions,
  treatmentFilter = "all",
  onTreatmentFilterChange,
  onResetFilters,
  onCreateInvestment,
  isFirstInvestmentSetup,
  title = "Investment Assets",
  subtitle =
    "Primary CRUD workspace for all holdings, contribution schedules, maturity dates, and attached notes.",
  action,
  showSummaryCards = true,
  pagination,
  onPageChange,
  sortModel = [],
  onSortModelChange,
}: InvestmentsAssetsViewProps) {
  return (
    <Stack spacing={2}>
      {showSummaryCards ? (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "repeat(4, minmax(0, 1fr))" },
            gap: 1.5,
          }}
        >
          <KpiCard
            title="Tracked Assets"
            value={filteredInvestments.length}
            icon={<Icon path={mdiBankOutline} size={1} />}
          />
          <KpiCard
            title="Active Assets"
            value={
              filteredInvestments.filter((item) => item.status === "active")
                .length
            }
            icon={<Icon path={mdiCheckCircleOutline} size={1} />}
          />
          <KpiCard
            title="Maturity Tracked"
            value={filteredInvestments.filter((item) => item.maturityDate).length}
            icon={<Icon path={mdiCalendarClockOutline} size={1} />}
          />
          <KpiCard
            title="Insured Assets"
            value={
              filteredInvestments.filter(
                (item) => Number(item.insuranceCover || 0) > 0,
              ).length
            }
            icon={<Icon path={mdiShieldCheckOutline} size={1} />}
          />
        </Box>
      ) : null}

      <SectionCard
        title={title}
        info={subtitle}
        action={action}
        contentSx={{
          display: "flex",
          flexDirection: "column",
          gap: 1.5,
          overflow: "hidden",
          scrollbarGutter: "auto",
          minWidth: 0,
        }}
      >
      <Box sx={{ flexShrink: 0 }}>
      <FilterBar onReset={onResetFilters} embedded>
        <SearchBar
          value={search}
          onChange={onSearchChange}
          placeholder="Search by name, type, institution, or reference"
        />
        {onTreatmentFilterChange ? (
          <Select
            size="small"
            value={treatmentFilter}
            onChange={(event) => onTreatmentFilterChange(event.target.value)}
            fullWidth
          >
            <MenuItem value="all">All Treatments</MenuItem>
            <MenuItem value="INVESTMENT">Investments</MenuItem>
            <MenuItem value="INSURANCE_SAVINGS">Insurance Savings</MenuItem>
            <MenuItem value="PROTECTION_EXPENSE">Protection Insurance</MenuItem>
          </Select>
        ) : null}
        <Select
          size="small"
          value={statusFilter}
          onChange={(event) => onStatusFilterChange(event.target.value)}
          fullWidth
        >
          <MenuItem value="all">All Status</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="matured">Matured</MenuItem>
          <MenuItem value="closed">Closed</MenuItem>
        </Select>
        <Select
          size="small"
          value={categoryFilter}
          onChange={(event) => onCategoryFilterChange(event.target.value)}
          fullWidth
        >
          {categoryOptions.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </Select>
      </FilterBar>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, minWidth: 0 }}>
        {filteredInvestments.length === 0 ? (
          <EmptyState {...(
          isFirstInvestmentSetup
            ? {
                title: "No investments added yet",
                description:
                  "Add your first investment to start tracking value, maturity, and recurring contributions.",
                actionLabel: "Add Investment",
                onAction: onCreateInvestment,
              }
            : {
                title: "No investments match current filters",
                description:
                  "Try broadening filters or add a new investment to expand your portfolio list.",
                actionLabel: "Add Investment",
                onAction: onCreateInvestment,
              }
          )} />
        ) : (
        <DataTable
          rows={filteredInvestments}
          columns={columns}
          containerSx={{ height: "100%" }}
          autoHeight={false}
          pagination
          paginationMode="server"
          sortingMode="server"
          pageSizeOptions={[25, 50, 100]}
          rowCount={pagination.total}
          sortModel={sortModel}
          onSortModelChange={onSortModelChange}
          paginationModel={{ page: pagination.page - 1, pageSize: pagination.limit }}
          onPaginationModelChange={({ page, pageSize }) => onPageChange(page + 1, pageSize)}
          sx={{
            "& .MuiDataGrid-row": { minHeight: 64 },
            "& .MuiDataGrid-cell": {
              display: "flex",
              alignItems: "center",
              whiteSpace: "normal",
              overflowWrap: "anywhere",
            },
          }}
          getRowHeight={() => "auto"}
        />
        )}
      </Box>
      </SectionCard>
    </Stack>
  );
}
