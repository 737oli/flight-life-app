import { Stack } from 'expo-router';
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import 'react-native-reanimated';
import HostedGate from "@/components/HostedGate";
import { FlightChangeAlerts } from "@/components/FlightChangeAlerts";
import { cloudBuild } from "@/services/hostedSession";
import { TimeDisplayProvider } from "@/services/TimeDisplayProvider";

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  return (
    <><Stack screenOptions={{ headerBackTitle: "Back" }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack><FlightChangeAlerts /></>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
          <GestureHandlerRootView style={{flex:1}}>
            <TimeDisplayProvider>
              {cloudBuild() ? <HostedGate><RootLayoutNav /></HostedGate> : <RootLayoutNav />}
            </TimeDisplayProvider>
          </GestureHandlerRootView>
  );
}

