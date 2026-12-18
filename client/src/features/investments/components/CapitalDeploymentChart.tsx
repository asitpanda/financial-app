import { Box, ButtonBase, Stack, Typography, useTheme } from "@mui/material";
import AppButton from "../../../components/common/AppButton";
import type { InvestmentCapitalDeploymentPoint } from "../investments.selectors";
import { getInvestmentChartSeriesColors } from "../../../colors";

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
  const theme = useTheme();
  const seriesColors = getInvestmentChartSeriesColors(theme.palette.mode);
  const maxAmount = Math.max(...data.map((point) => point.invested), 1);
  const xAxisStep = Math.max(1, Math.ceil((data.length - 1) / 3));

  return (
    <Stack spacing={1.5} sx={{ height: "100%", minWidth: 0 }}>
      {isDrillMode ? (
        <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
          <AppButton size="small" variant="text" onClick={onBack}>
            Back to years
          </AppButton>
        </Box>
      ) : null}
      <Box sx={{ flex: 1, minHeight: 0, minWidth: 0 }}>
        <Box
          role="group"
          aria-label={`${isDrillMode ? "Monthly" : "Annual"} gross capital deployment chart`}
          sx={{
            display: "grid",
            gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))`,
            alignItems: "end",
            columnGap: { xs: 0.5, sm: 1 },
            height: "100%",
          }}
        >
          {data.map((point, index) => (
            <ButtonBase
              key={point.label}
              onClick={() => onDrill(point.label)}
              aria-label={`${point.label}: ${formatValue(point.invested)} gross capital added; ${isDrillMode ? "view capital additions" : "view months"}`}
              title={`${point.label}: ${formatValue(point.invested)}`}
              sx={{
                display: "grid",
                gridTemplateRows: "minmax(0, 1fr) 32px",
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
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "flex-end",
                  minHeight: 0,
                  borderBottom: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Typography variant="caption" color="text.secondary" noWrap sx={{ mb: 0.5, flexShrink: 0 }}>
                  {formatValue(point.invested)}
                </Typography>
                <Box
                  sx={{
                    height: `calc((100% - 24px) * ${point.invested / maxAmount})`,
                    minHeight: point.invested > 0 ? 3 : 0,
                    flexShrink: 0,
                    bgcolor: seriesColors.investedAltHex,
                    opacity: 0.72,
                    borderRadius: "4px 4px 0 0",
                  }}
                />
              </Box>
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{
                  mt: 0.75,
                  overflow: "visible",
                  width: "max-content",
                  justifySelf: index === 0 ? "start" : index === data.length - 1 ? "end" : "center",
                  visibility:
                    index === 0 ||
                    index === data.length - 1 ||
                    (index % xAxisStep === 0 && data.length - 1 - index >= xAxisStep)
                      ? "visible"
                      : "hidden",
                }}
              >
                {point.label}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
      </Box>
    </Stack>
  );
}
