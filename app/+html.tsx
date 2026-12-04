import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function Html({ children }: PropsWithChildren) {
  const lab = process.env.EXPO_PUBLIC_FLIGHT_LIFE_LAB === "true";
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="referrer" content="no-referrer" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0066CC" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/flight-life-192.png" />
        <ScrollViewStyleReset />
        {lab && <>
          <title>Flight Life Test</title>
          <meta name="apple-mobile-web-app-title" content="Flight Life Test" />
          <style>{`body::before{content:"Flight Life Test · Synthetic data";display:block;position:fixed;inset:0 0 auto;z-index:2147483647;background:#155640;color:white;font:600 12px/20px system-ui;text-align:center;pointer-events:none}body{padding-top:20px;box-sizing:border-box}[aria-modal=true]{margin-top:20px}`}</style>
          <script src="/lab-bootstrap.js" />
        </>}
        {!lab && process.env.NODE_ENV === "production" && (
          <script defer src="/register-service-worker.js" />
        )}
      </head>
      <body>{children}</body>
    </html>
  );
}
