/**
 * Parent Monitor Screen.
 * This screen is an alternate entry point if navigation goes directly
 * to the monitor. Currently the parent/index.tsx handles both scanning
 * and monitoring phases. This file exists as a route placeholder.
 */
import React from 'react';
import { Redirect } from 'expo-router';

export default function MonitorScreen() {
  // Redirect to the parent index which handles both phases
  return <Redirect href="/parent" />;
}
