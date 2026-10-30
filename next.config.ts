import type { NextConfig } from 'next';
const config: NextConfig = {
  // Keep isolated backend verification from replacing a running dev build.
  distDir: process.env.EARVINS_GUEST_TEST_DIST === '1' ? '.next-guest-tests' : '.next',
};
export default config;
