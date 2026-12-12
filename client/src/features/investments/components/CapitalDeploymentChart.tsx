import { Box, ButtonBase, Stack, Typography } from "@mui/material";
import AppButton from "../../../components/common/AppButton";
import type { InvestmentCapitalDeploymentPoint } from "../investments.selectors";

interface CapitalDeploymentChartProps {
  data: InvestmentCapitalDeploymentPoint[];
  onDrill: (label: string) => void;
  onBack: () => void;
  isDrillMode: boolean;
  formatValue: (value: number) => string;
}

export default function CapitalDeploymentChart({
  data,
  onDrill,
  onBack,
  isDrillMode,
  formatValue,
}: CapitalDeploymentChartProps) {
  const maxAmount = Math.max(...data.map((point) => point.invested), 1);
  const minChartWidth = Math.max(data.length * 64, 480);

  return (
    <Stack spacing={1.5}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {isDrillMode ? "Monthly contributions" : "Annual contributions"}
        </Typography>
        {isDrillMode ? (
          <AppButton size="small" variant="text" onClick={onBack}>
            Back to years
          </AppButton>
        ) : null}
      </Box>
      <Box sx={{ overflowX: "auto", pb: 0.5 }}>
        <Box
          role="group"
          aria-label={`${isDrillMode ? "Monthly" : "Annual"} gross capital deployment chart`}
          sx={{
            display: "grid",
            gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(48px, 1fr))`,
            alignItems: "end",
            gap: 1,
            minWidth: minChartWidth,
            height: 250,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          {data.map((point) => (
            <ButtonBase
              key={point.label}
              disabled={isDrillMode}
              onClick={() => onDrill(point.label)}
              aria-label={`${point.label}: ${formatValue(point.invested)} gross capital added`}
              title={`${point.label}: ${formatValue(point.invested)}`}
              sx={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                alignItems: "stretch",
                height: "100%",
                minWidth: 0,
                borderRadius: 1,
                "&:focus-visible": {
                  outline: "2px solid",
                  outlineColor: "primary.main",
                  outlineOffset: 2,
                },
              }}
            >
              <Typography variant="caption" color="text.secondary" noWrap sx={{ mb: 0.5 }}>
                {formatValue(point.invested)}
              </Typography>
              <Box
                sx={{
                  height: `${(point.invested / maxAmount) * 72}%`,
                  minHeight: point.invested > 0 ? 3 : 0,
                  bgcolor: "primary.main",
                  opacity: 0.72,
                  borderRadius: "4px 4px 0 0",
                }}
              />
              <Typography variant="caption" color="text.secondary" noWrap sx={{ mt: 0.75 }}>
                {point.label}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
      </Box>
    </Stack>
  );
}
