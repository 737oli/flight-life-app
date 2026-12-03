import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function Html({ children }: PropsWithChildren) {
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
        {process.env.NODE_ENV === "production" && (
          <script defer src="/register-service-worker.js" />
        )}
      </head>
      <body>{children}</body>
    </html>
  );
}
