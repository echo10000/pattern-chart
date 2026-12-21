import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.echo10000.patternchart",
  appName: "Pattern Chart",
  webDir: "dist",
  backgroundColor: "#131722",
  server: {
    androidScheme: "https",
    hostname: "localhost",
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#131722",
  },
};

export default config;
