// These links are third-party PowerPoint file pages, not interactive applications.
export const PROJECT_DEMOS = [
  { id: "amazn-ai", title: "Amazn AI", category: "AI / PROJECT PRESENTATION", description: "Explore the Amazn AI project presentation.", filename: "Amazn_AI_Atherva.pptx", url: "https://www.mediafire.com/file/9hb1q46w1lm75fi/Amazn_AI_Atherva.pptx/file", icon: "bot" as const },
  { id: "portfolio", title: "Somnagentics Portfolio", category: "OUR WORK / PORTFOLIO", description: "An overview of Somnagentics's work and capabilities.", filename: "Atherva_Portfolio_v2.pptx", url: "https://www.mediafire.com/file/c5h49036r2rocfb/Atherva_Portfolio_v2.pptx/file", icon: "document" as const },
  { id: "cafe-sales", title: "Cafe Sales Analysis", category: "CAFE / DATA ANALYSIS", description: "A presentation of our cafe sales analysis project.", filename: "Cafe_Sales_Analysis_Atherva.pptx", url: "https://www.mediafire.com/file/07xm0br1j7ka9tr/Cafe_Sales_Analysis_Atherva.pptx/file", icon: "chart" as const },
  { id: "hospital-analysis", title: "Hospital Management Analysis", category: "HOSPITAL / ANALYTICS", description: "A presentation of our hospital management analysis project.", filename: "Hospital_Management_Analysis_Atherva.pptx", url: "https://www.mediafire.com/file/sj07w6tr7pavwy9/Hospital_Management_Analysis_Atherva.pptx/file", icon: "database" as const },
] as const;
export type ProjectDemo = (typeof PROJECT_DEMOS)[number];
