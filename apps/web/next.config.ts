import type { NextConfig } from "next";
import { resolve } from "node:path";
import fiberCourse from "../../content/fiber-micropayments/proposed-registration.json";

const includeFiber =
  process.env.LESSONLATCH_FIBER_RELEASE_SEAL === fiberCourse.sealSha256;
const traceExclusions = [
  "../../content/customer-churn/v1.0.1/**/*",
  ...(includeFiber ? [] : ["../../content/fiber-micropayments/**/*"]),
];

const config: NextConfig = {
  transpilePackages: [
    "@lessonlatch/domain",
    "@lessonlatch/database",
    "@lessonlatch/validation",
  ],
  outputFileTracingRoot: resolve(process.cwd(), "../.."),
  outputFileTracingIncludes: {
    "/*": [
      "../../content/customer-churn/v1.0.0/**/*",
      ...(includeFiber
        ? ["../../content/fiber-micropayments/v1.0.0/**/*"]
        : []),
    ],
  },
  outputFileTracingExcludes: {
    "/*": traceExclusions,
    "next-server": traceExclusions,
  },
  poweredByHeader: false,
};

export default config;
