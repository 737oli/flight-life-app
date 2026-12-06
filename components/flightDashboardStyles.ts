import Colors from "@/constants/Colors";
import { StyleSheet } from "react-native";

export const offDaySurface = {
  backgroundColor: "#ecfdf3",
  borderColor: "#bbf7d0",
};

export const offDayText = {
  color: Colors.light.text,
};

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  content: {
    paddingBottom: 32,
  },
  header: {
    padding: 20,
    paddingBottom: 10,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    color: Colors.light.text,
    marginBottom: 4,
  },
  date: {
    fontSize: 16,
    color: Colors.light.secondary,
  },
  banner: {
    alignItems: "center",
    backgroundColor: `${Colors.light.warning}14`,
    borderColor: `${Colors.light.warning}50`,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginHorizontal: 20,
    marginTop: 8,
    padding: 12,
  },
  bannerText: {
    color: Colors.light.text,
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
  statePanel: {
    alignItems: "center",
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 14,
    marginHorizontal: 20,
    marginTop: 18,
    padding: 24,
  },
  stateTitle: {
    color: Colors.light.text,
    fontSize: 18,
    fontWeight: "700",
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  section: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  decisionReference: {
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    padding: 10,
  },
  decisionReferenceAttention: {
    backgroundColor: `${Colors.light.warning}12`,
    borderColor: `${Colors.light.warning}45`,
  },
  decisionReferenceConfirmed: {
    backgroundColor: `${Colors.light.success}10`,
    borderColor: `${Colors.light.success}35`,
  },
  decisionReferenceMain: {
    flex: 1,
  },
  decisionReferenceText: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "800",
  },
  decisionReferenceTextAttention: {
    color: Colors.light.warning,
  },
  decisionReferenceTextConfirmed: {
    color: Colors.light.success,
  },
  decisionReferenceMeta: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  decisionSummaryBadge: {
    backgroundColor: `${Colors.light.tint}16`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  decisionSummaryBadgeText: {
    color: Colors.light.tint,
    fontSize: 11,
    fontWeight: "800",
  },
  decisionSummaryBadgeConfirmed: {
    backgroundColor: `${Colors.light.success}18`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  decisionSummaryBadgeConfirmedText: {
    color: Colors.light.success,
    fontSize: 11,
    fontWeight: "800",
  },
  decisionSummaryBadgeReview: {
    backgroundColor: `${Colors.light.warning}20`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  decisionSummaryBadgeReviewText: {
    color: Colors.light.warning,
    fontSize: 11,
    fontWeight: "800",
  },
  sectionHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    color: Colors.light.text,
    fontSize: 20,
    fontWeight: "700",
  },
  sectionMeta: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 5,
  },
  dayCard: {
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14,
  },
  offDayCard: {
    ...offDaySurface,
    paddingVertical: 10,
  },
  dayHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  dayDate: {
    color: Colors.light.text,
    fontSize: 17,
    fontWeight: "800",
  },
  dayKind: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 2,
  },
  timePill: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: Colors.light.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  timePillText: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "700",
  },
  mutedText: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 8,
  },
  stationText: {
    color: Colors.light.text,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 10,
  },
  flightList: {
    gap: 8,
    marginTop: 12,
  },
  flightRow: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 10,
  },
  flightMain: {
    flex: 1,
  },
  flightTitle: {
    color: Colors.light.text,
    fontSize: 15,
    fontWeight: "800",
  },
  flightRoute: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  aircraftCode: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "800",
  },
  opsChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  opsChip: {
    alignItems: "center",
    backgroundColor: `${Colors.light.tint}14`,
    borderRadius: 999,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  opsChipMuted: {
    backgroundColor: `${Colors.light.secondary}16`,
  },
  opsChipPurple: {
    backgroundColor: "#5B4BAA18",
  },
  opsChipWarning: {
    backgroundColor: `${Colors.light.warning}20`,
  },
  opsChipDelayed: {
    backgroundColor: "#fee2e2",
  },
  opsChipText: {
    color: Colors.light.tint,
    fontSize: 11,
    fontWeight: "800",
  },
  opsChipTextMuted: {
    color: Colors.light.secondary,
  },
  opsChipTextPurple: {
    color: "#5B4BAA",
  },
  opsChipTextWarning: {
    color: Colors.light.warning,
  },
  warningRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    marginTop: 10,
  },
  warningText: {
    color: Colors.light.warning,
    fontSize: 13,
    fontWeight: "700",
  },
  modalContainer: {
    backgroundColor: Colors.light.background,
    flex: 1,
  },
  modalHeader: {
    alignItems: "center",
    backgroundColor: Colors.light.card,
    borderBottomColor: Colors.light.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 16,
  },
  flightModalHeader: {
    paddingTop: 28,
  },
  modalTitleGroup: {
    flex: 1,
  },
  modalTitle: {
    color: Colors.light.text,
    fontSize: 22,
    fontWeight: "800",
  },
  modalSubtitle: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 3,
  },
  iconButton: {
    alignItems: "center",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 40,
    minWidth: 40,
  },
  modalContent: {
    gap: 14,
    padding: 20,
    paddingBottom: 36,
  },
  detailSection: {
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
  },
  decisionDetailHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
  decisionDetailTitleGroup: {
    flex: 1,
  },
  decisionDetailTitle: {
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 4,
  },
  decisionDetailReason: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    marginBottom: 5,
  },
  openDecisionsButton: {
    alignItems: "center",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
  },
  openDecisionsButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  detailSectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  detailSectionTitle: {
    color: Colors.light.text,
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 10,
  },
  operationsHeading: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  operationsHeadingTitle: {
    marginBottom: 0,
  },
  operationsBadge: {
    color: "#424b53",
    backgroundColor: "#e8ebee",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: "700",
  },
  operationsBadgeLive: {
    color: "#166534",
    backgroundColor: "#dcfce7",
  },
  delayedBadge: {
    color: "#b91c1c",
    backgroundColor: "#fee2e2",
  },
  aircraftChangedBadge: {
    color: "#92400e",
    backgroundColor: "#fef3c7",
  },
  departureTargets: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingTop: 10,
    marginTop: 10,
    gap: 6,
  },
  departureTarget: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 3,
  },
  departureTargetValue: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 2,
    maxWidth: "100%",
  },
  targetDelay: {
    marginTop: -2,
  },
  lateDelta: {
    color: "#b91c1c",
  },
  refreshButton: {
    alignItems: "center",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 36,
    minWidth: 36,
  },
  detailMuted: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  loadingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  opsDetailList: {
    gap: 10,
  },
  detailRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
  detailRowContent: {
    flex: 1,
  },
  detailLabel: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 2,
  },
  detailValue: {
    color: Colors.light.text,
    fontSize: 15,
    fontWeight: "700",
  },
  detailValueWithBadge: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
  },
  transportLeaveTime: {
    fontSize: 12,
  },
  detailValueMuted: {
    color: Colors.light.secondary,
  },
  superscript: {
    fontSize: 10,
    fontWeight: "800",
    lineHeight: 12,
  },
});
